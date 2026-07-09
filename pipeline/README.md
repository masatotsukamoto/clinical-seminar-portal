# Pipeline Notes

## Route1 handoff notes

- `jscpt_crc_training` currently yields PDF candidate URLs. Verify/extract must support reading text from PDFs; HTML-only extraction would drop this high-priority source.
- `pmda_seminar` is parsed by the generic parser and `rawDateGuess` can include publication dates rather than event dates. Verify/extract must re-read the destination page and derive the event date from body context instead of trusting discover's date guess.
- `jcroa` is high priority, but route1 fetches currently fail for all configured URLs. Verify should diagnose whether this is DNS reachability, User-Agent blocking, TLS, timeout, or another transport issue.
