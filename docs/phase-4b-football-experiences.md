# Football experiences

| Request | Preset | Status |
| --- | --- | --- |
| Zelf scoren | `score_goal` | Definition and multi-shot plan. Not execution-ready. |
| Vrije trap | `free_kick` | Definition and multi-shot plan. Not execution-ready. |
| Doelpunt vieren | `goal_celebration` | Existing id. Celebration only. |
| Penalty | `penalty_kick` | Existing id. |
| Scoren en daarna vieren | sequence `score_goal` then `goal_celebration` | Both actions kept. No generation. |
| Alleen “doelpunt” | ambiguous question | Unchanged. |

`score_goal` is four shots: approach, foot contact, the ball reaching the net with a different goalkeeper, and an optional celebration that does not replace the goal. From a portrait the quote is 288 HC. From a full-body character it is 276 HC. Those numbers are catalog arithmetic, not an invoice, and the pictures have not been generated.

A television photo of a pitch is refused as extraction. It is not implemented. A person photo plus a stadium photo is not a start frame and an end frame.

Ball contact, a single ball, and a coherent goal are continuity requirements in the prompt. They are not visually verified.
