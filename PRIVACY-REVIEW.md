# Privacy: what a qualified person should check

This list is for a lawyer or a privacy specialist to work through **before** Robot Quest is used with children or schools. It is not legal advice, and nothing here says that the game complies with any law.

## What the game stores

| What | Why | Where | How long |
|---|---|---|---|
| Try It: stars, programs, settings | To continue later | Only in the browser on that device | Until erased |
| Generated nickname, 4-picture secret (as a hash) | To return on another device | Supabase | Until the student or class is deleted, or 12 months after the class's last activity |
| Stars, number of runs, latest program for each mission, last activity | To continue, and so the teacher can help | Supabase, and the device until sign-out | Same |
| Teacher's email, class names, class codes | Sign-in and running a class | Supabase | Classes: as above. Email: until removed by hand |
| Scrambled network address after a wrong code or nickname | To slow down guessing | Supabase | Up to about a day, or until the next clean-up |

The game does not ask for real names, birthdays, email addresses, photos, voices or locations of children. It has no chat, ads or tracking.

## Questions to have answered

**United States, federal**
- [ ] COPPA: is a generated nickname with a sign-in token and progress "personal information" here? Is parental consent, or consent given by a school, needed? Is the direct notice to parents in place?
- [ ] COPPA: do the current rules on written data retention and security programs apply, and are they met?
- [ ] FERPA: if a school uses the game, are class records "education records"? What agreement with the school is needed?

**States and other countries**
- [ ] Student-privacy laws of each state where the program runs, and any contract terms that school districts require.
- [ ] If anyone outside the United States uses it: the rules there, for example GDPR and the UK Children's Code.

**Companies involved**
- [ ] Supabase: data processing agreement signed, region of the project suitable, backups and log retention understood.
- [ ] GitHub Pages: it sees each visitor's network address. Is it suitable for a site aimed at children, under its terms?
- [ ] If an email service is connected for teacher sign-in: its agreement as well.

**How we work**
- [ ] Is the privacy page (`#privacy` in the game) correct, complete and easy enough to understand? Does it name a contact person?
- [ ] Who answers a parent who asks to see or delete data, and how quickly?
- [ ] Teachers keep the list that links nicknames to children outside the game. Is there a rule for where, and for how long?
- [ ] What happens after a data breach: who is told, and when?
- [ ] Who has access to the Supabase account? Is two-step sign-in turned on?
- [ ] Children can type text into Python programs, comments and variable names, and the teacher can read it. Is a reminder not to type personal details needed?
- [ ] Read-aloud uses voices installed on the device. Confirm that this holds on the devices you use.

## Known limits

- A picture secret is weaker than a password, by design. Someone who knows the class code and a nickname has a small chance of guessing it before the lock.
- A copy of a deleted student's progress can stay in the browser of a device where the student never signed out.
- Deleted data may remain in the database company's backups for a limited time.
