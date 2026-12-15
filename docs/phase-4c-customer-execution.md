# Customer execution

The intended path is select, add the required photo, see the plan, confirm a bound quote, then prepare and move. The bound quote and the failure stops exist in `confirmCreativeQuote`.

What a test can do:

- Reject a balance below the quote.
- Reject a quote whose operations changed.
- Return the same version when the same confirmation key is sent again.
- Stop on preparation, motion, audio or montage without a second charge.
- Keep older version ids.

What it does not do:

- Sign in a customer.
- Reserve or capture HC.
- Call Vidu, ElevenLabs or any other provider.
- Write a project or an export.
- Replace the existing pay button. The instant preset cards show the required inputs and then use the existing prefill route. The live pay button was not retargeted.

An ordinary customer cannot yet receive a finished red-carpet video from this work alone. The next step is a separately approved real test after the quote is connected to the existing confirmation screen.
