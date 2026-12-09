// Excerpt from src/stun.rs (the monitor): the size-based fallback that
// turns Steam's STUN connectivity checks into round-trip-time samples.
//
// Matching policy. Requests to each peer are queued in time order. When a
// reply arrives:
// 1. requests older than `timeout` are discarded and counted as lost;
// 2. the reply is paired with the NEWEST request sent before it, and any
//    older outstanding requests are counted as lost.
//
// Why newest and not oldest: the oldest-first rule fails badly after a single
// lost reply. The unanswered request stays at the front of the queue, so every
// later reply is paired with the request sent one check earlier: a relayed
// 22 ms RTT read as ~515 ms for the rest of the session. Newest-first recovers
// on the very next reply. (Live, exact pairing by STUN transaction ID is used
// instead whenever packet headers are available.)

    /// Handle a reply-sized packet.
    fn on_reply(&mut self, d: &Datagram) -> Option<Matched> {
        let c = self.counters.entry(d.remote).or_default();
        c.replies += 1;
        let q = self.pending.entry(d.remote).or_default();

        // Step 1: expire requests too old to be answered by this reply.
        while let Some(&t) = q.front() {
            if d.t_ns - t > self.cfg.timeout_ns {
                q.pop_front();
                c.lost_requests += 1;
            } else {
                break;
            }
        }

        // Step 2: pair with the newest request sent at or before the reply.
        // Requests timestamped after the reply are left alone, so the RTT can
        // never be negative.
        match q.iter().rposition(|&t| t <= d.t_ns) {
            Some(i) => {
                let t_req = q[i];
                // The `i` requests in front of it were never answered.
                c.lost_requests += i as u64;
                q.drain(..=i);
                c.matched += 1;
                if self.cfg.skip_first_pair && c.matched == 1 {
                    return None;
                }
                Some(Matched {
                    remote: d.remote,
                    t_ns: d.t_ns,
                    rtt_ms: (d.t_ns - t_req) as f64 / 1e6,
                })
            }
            // A reply with no request waiting (or only later ones).
            None => {
                c.unmatched_replies += 1;
                None
            }
        }
    }
