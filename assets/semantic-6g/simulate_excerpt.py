# Excerpt from sim/simulate.py (ECE 514 semantic-communication study).
# Event-driven FCFS queue: samples arrivals and service times, then applies
# the exact single-server recursion start_i = max(a_i, finish_(i-1)).
# Time units are seconds. BASE holds the illustrative baseline parameters.
import math
import numpy as np

BASE = dict(f=20., bg=20., bits=2000., capacity=1_200_000., fixed=.012,
            deadline=.05, loss=.01, correct=.95, warmup=60., duration=600.)
def queue_events(arrival, service):
    """Explicit event times for an unlimited FCFS, work-conserving server."""
    start=np.empty(len(arrival)); finish=np.empty(len(arrival)); last=0.
    for i,(a,s) in enumerate(zip(arrival,service)):
        start[i]=max(a,last); last=start[i]+s; finish[i]=last
    return start,finish

def analytical(n,p):
    lam=n*p['f']+p['bg']; mu=p['capacity']/p['bits']; gap=mu-lam
    if gap<=0: return dict(rho=lam/mu,stable=False)
    rd=(1-p['loss'])*(-math.expm1(-gap*(p['deadline']-p['fixed']))) if p['deadline']>p['fixed'] else 0.
    return dict(stable=True,rho=lam/mu,latency_ms=1000*(p['fixed']+1/gap),
                p99_ms=1000*(p['fixed']+math.log(100)/gap),jitter_ms=1000/gap,
                pdr=1-p['loss'],timely=rd,useful=p['correct']*rd,
                useful_updates_s=n*p['f']*p['correct']*rd)

def run(n,traffic,service_kind,p,seed):
    streams=np.random.SeedSequence(seed).spawn(5)
    ar,br,sr,lr,qr=[np.random.default_rng(s) for s in streams]
    end=p['warmup']+p['duration']
    if traffic=='poisson':
        robots=poisson(n*p['f'],end,ar)
    elif traffic=='periodic':
        phases=ar.uniform(0,1/p['f'],n)
        robots=np.concatenate([np.arange(ph,end,1/p['f']) for ph in phases])
    elif traffic=='synchronized':
        phase=ar.uniform(0,1/p['f'])
        robots=np.repeat(np.arange(phase,end,1/p['f']),n)
    else: raise ValueError(traffic)
    bg=poisson(p['bg'],end,br)
    a=np.concatenate([robots,bg]); tag=np.arange(len(a))<len(robots)
    order=np.argsort(a,kind='stable'); a=a[order];tag=tag[order]
    mean_s=p['bits']/p['capacity']
    service=sr.exponential(mean_s,len(a)) if service_kind=='exponential' else np.full(len(a),mean_s)
    starts,ends=queue_events(a,service)
    # Arrival cohort: keep every robot packet entering during measurement,
    # including its completion beyond the measurement window (drain queue).
    mask=tag & (a>=p['warmup']) & (a<end)
    delay=ends[mask]-a[mask]+p['fixed']
    delivered=lr.random(len(delay))>=p['loss']
    semantic=qr.random(len(delay))<p['correct']
    timely=delivered & (delay<=p['deadline'])
    received=delay[delivered]
    busy=np.maximum(0,np.minimum(ends,end)-np.maximum(starts,p['warmup'])).sum()/p['duration']
    assert 0<=busy<=1+1e-10
    assert np.all(ends>=a) and np.all(starts[1:]>=ends[:-1])
    return dict(packets=len(delay),rho=busy,latency_ms=received.mean()*1000,
                p99_ms=np.quantile(received,.99)*1000,jitter_ms=received.std(ddof=1)*1000,
                pdr=delivered.mean(),timely=timely.mean(),useful=(timely & semantic).mean(),
                useful_updates_s=(timely & semantic).sum()/p['duration'],
                observed_arrivals_s=len(a[(a>=p['warmup'])])/p['duration'])
