# Browser tests

Each script opens Google Chrome and runs the offline demo the way a person would: logging in,
tapping through screens and checking what they show. They need Chrome installed; Playwright
(`playwright-core`, already in the project) drives it.

```bash
npm run e2e                    # build the demos, serve them, run every test (about 6 minutes)
npm run e2e -- staff admin/    # only tests whose path contains one of these words
npm run e2e -- --no-build      # reuse the last builds
```

The runner serves the gym demo on port 5197, the admin demo on 5198 and the gym demo as the phone
apps build it (`VITE_STORE_RULES=true`) on 5199. It runs three tests at a time,
then stops its servers. A test fails when it cannot do a step, when the page reports an error, or
when one of its own checks fails. Each test's output, screenshots and downloads go to `e2e/.out/`;
the builds go to `e2e/.build/`. Both are ignored by git.

To run one script against a server you already started, set its address:

```bash
npx vite preview --mode demo --port 5197     # after npm run build:demo
GYM_URL=http://localhost:5197 node e2e/gym/tabs.mjs
```

`GYM_URL`, `ADMIN_URL`, `STORE_URL` and `E2E_OUT` (the output folder, default `e2e/.out`, which must exist)
set where a script goes. `export`, `pause-membership`, `front-desk-staff` and `renewal-reminders`
also run against a Supabase build seeded with `supabase/seed.sql`: set `E2E_MODE=sb` so they use
its member ids.

| Test | What it covers |
| --- | --- |
| `gym/smoke` | Demo owner login, switch to Burmese, log out, join a gym with its code |
| `gym/tabs` | Every member and owner tab opens with its heading |
| `gym/text-size` | The welcome screen having no text size switch; choosing Largest in Settings, the welcome text growing after logging out and the size kept after logging in again, the members list stacking the status under the name, and changing it back in Settings |
| `gym/owner-members` | Members list, add, renew by KBZPay, assign a plan, remove |
| `gym/owner-workouts-and-more` | Exercises, plans, join code, gym prices, announcements |
| `gym/member-today-and-me` | Check in with the gym code, workout checklist, edit profile |
| `gym/member-progress-and-food` | Weight chart, weigh-ins, goal, food log with a photo |
| `gym/community` | Posts, likes, comments, photos, sharing, owner moderation |
| `gym/gymo-plan-payment` | Choosing a Gymo plan and sending a wallet payment |
| `gym/legal-and-delete-account` | Privacy and terms pages, deleting a member account and a gym |
| `gym/first-day-checklist` | The new-gym checklist |
| `gym/join-links` | `?mode=` and `?code=` links on the welcome screen |
| `gym/import-members` | Importing members from Excel, CSV and a pasted list (files in `fixtures/`) |
| `gym/export` | Members and payments exports |
| `gym/pause-membership` | Pausing and resuming a membership |
| `gym/front-desk-staff` | Adding staff and what staff can open |
| `gym/renewal-reminders` | Renewal reminders by SMS and Viber |
| `gym/renew-in-app` | Wallet accounts, a member renewing in the app, the front desk confirming or turning it down |
| `gym/class-booking` | Booking a class spot, the waiting list, the front desk's list of who is coming |
| `gym/expenses` | Adding, changing and deleting expenses, a monthly cost, the CSV, profit in the report |
| `gym/day-passes` | The front desk selling a day pass to a walk-in (wrong phone refused), checking in a 10-visit pass once a day, finding a visitor by phone, selling offline and sending later, taking the sale back in the shop; the owner adding a pass (visits must fit in the days) and seeing passes sold and visitors who joined |
| `gym/equipment` | Home counting machines out of order and services due; the front desk marking a machine out of order with a note, logging a repair with no cost (keeping what was wrong) and a service; the member seeing what is out of order on Today; the owner logging a repair with a cost (a repairs expense) and seeing it in the history, adding a machine and removing one |
| `gym/leaderboard` | The member's place on Today (two check-ins on one day count once) opening the board; the podium, the list and their own place for this week, month and year, checked against the saved visits; turning "Show me on the leaderboard" off (gone from the board and Today) and back on; the Community card counting days; the front desk seeing the same board without the switch |
| `gym/notifications` | The bell's count on every tab; the Notifications page newest first with what was new, filters for My gym and Gymo, marking read on opening, opening Today from an announcement; the owner sending to members and to the front desk, each seeing only theirs (Today, More, Notifications); a renewal at the desk landing in the member's notifications |
| `gym/profile-picture` | A member picking a library face and color on Me (Cancel keeps the old one; skin tones for People), then a photo cut to its middle square shown on Me, Today's header and the leaderboard, then back to the automatic face; the front desk taking a member's photo (shown in the members list); the owner picking a face in Edit profile |
| `gym/discounts` | The owner's running code and ended sale on Home > Discounts, making a sale for everyone and a code already used refused; the front desk renewing with the New Year code (the payment keeps what came off); a member renewing in the app getting the sale at once, a wrong code refused and NEWYEAR taking 20% off; the owner seeing what New Year gave, deleting the unused sale and stopping New Year |
| `gym/guests` | The member's Free guest visit card on Today (visits left, the friend invited), a member refused as a guest, inviting until none are left and taking a pass back; the front desk seeing who is expected on Home and letting the friend in (the member told, the friend an enquiry "Guest of Ma Thiri"); the owner turning guest visits off |
| `gym/sharing` | Nay Lin's account on Home and on Shared accounts? (2 phones), marked "Another phone" on today's check-ins, and "It's fine" remembering his phones; the changing QR with its own code and countdown, and the owner turning the printed QR off; Ko Htet's printed-code check-in refused, the changing code working from his phone, his pass with a ticking clock; his account checking in from a friend's phone, marked and the owner told |
| `gym/missing` | The owner's "1 paid-up member stopped coming" on Home and Su Myat (last came 11 days ago) on Not coming lately, 14 days taking her off and 10 bringing her back; the desk messaging her by SMS (logged, shown on her row) with "in the app" off until she has the app, then telling her in the app; the owner's month numbers and her leaving the list after a visit |
| `gym/activity` | The front desk renewing Ko Htet for less than the price (logged with the real price, the owner told) and seeing the last shift's note on the cash drawer, with no log of its own; the owner's "to check this week" on Home, the line marked "Check this", the Check this filter and his own lines (never flagged) |
| `gym/challenges` | The member's running challenge on Today (days so far, days left, a progress bar), their badge on Me and badge counts on the leaderboard; Home's Challenges row and the list; the owner setting a challenge (a goal bigger than its days cannot be saved) and members told; the front desk checking Su Myat in so she earns the badge; the desk seeing the list without add or remove; removing the challenge with its badges |
| `gym/busy-now` | The member's How busy card on Today (nobody in the last 90 minutes, how busy that is, the usual visits per hour with now marked, usually busiest around 6 pm; no switch); the front desk checking someone in and Home counting them; the owner turning it off (the member no longer sees it) and on again |
| `gym/feedback` | A member opening Feedback from Me (earlier praise with the owner's answer), sending a 3-star complaint without their name; the owner's Home row and Feedback page (average, not answered, the complaint without a name) and reply; the member told and reading the answer; no Feedback row for the front desk |
| `gym/leads` | Home's "to call today" count and the Enquiries page (this month's numbers; Call today, Waiting, Joined or not interested); adding an enquiry (a name is needed; a member's phone is refused); marking one called with the next day; "Add as member" filling in the member form and the enquiry becoming joined; opening a not-interested one again, marking one not interested and deleting one; the owner seeing the same list |
| `gym/closed-days` | The owner adding closed days coming up (a preview of who gets days back; a warning for days already closed), then a day closed today that adds a day to running memberships at once and not to ended ones; Home's card and row; the member's Today card with their added day and both notifications; the front desk seeing the list without add or remove; removing the closure taking the day back |
| `gym/families` | A member's family on their page; renewing it together at the family price (one payment by the payer, everyone ends on the same day, a note that a member gets extra days to line up, "Family of 2" in payments); adding a member and changing the payer; making a new family where a member already in one can't join; the member's family on Me; the owner changing family prices, the report's family renewals and breaking a family up |
| `gym/lockers` | Home counting free lockers; the front desk renting a free locker to a member from the grid, extending one that ends soon from the day after, taking one back, and renting one by KBZPay from a member's page (shown as "Locker · 1 month" in payments); the member's locker on Me; the owner setting the rent, adding A1-A3, a number used twice refused, and removing a locker |
| `gym/birthdays` | Home counting who to celebrate today; the front desk greeting a birthday by SMS with the owner's gift of free days and a 50-visit milestone in the app only, seeing who greeted whom, and setting a member's birthday on their page; the member's birthday card on Today and milestones on Me; the owner turning the gift off |
| `gym/pay-in-parts` | Home and Money owed showing who owes; the front desk taking a payment toward it (not more than is owed), the rest offline and sent later; renewing a member with part paid now, the payment row and the ready payment reminder; the member seeing what she owes on Me; the owner's report and turning it off in More |
| `gym/staff-attendance` | The front desk clocking in with the check-in code (late after the shift start, only the day's first shift), clocking out and seeing the month's shifts; the owner seeing days, hours and late days, setting salary and shift start, and paying the salary into expenses |
| `gym/win-back` | Members whose membership ended listed by when, picking several and messaging them at once with the comeback offer, renewing with the offer (free days, marked as a comeback; not for active members), the owner changing the offer to % off and seeing who came back |
| `gym/membership-types` | Adding types (a repeated name refused), renewing a member as a Student at its price, the type on her page and payments and offered next time, the types in in-app renewal, taking off a used type and deleting an unused one, income by type in the report |
| `gym/referrals` | A member's friend code and free days, joining with an invite link, the friend's first payment rewarding the member, "Brought by" locked after that and picked when adding a member, the owner's reward setting and report |
| `gym/shop` | Selling for cash and KBZPay, a sale taken back, a sale offline, adding and restocking products, shop sales in the drawer and report |
| `gym/cash-drawer` | Closing the cash drawer: a blind count by notes, money paid out and taken out, the owner's view, a short count |
| `gym/offline-desk` | No internet: a check-in, a renewal and a training session saved on the phone, sent when back online, one refused and removed |
| `gym/personal-training` | Training packs: adding one, selling it, ticking sessions off and undoing, the member's count, the coach report |
| `gym/class-attendance` | Marking who came to a class, a check-in marking it, a member's class record, the classes report |
| `gym/branches` | The Multi-branch plan, adding and removing branches, branch chips, home branches, a QR per branch |
| `admin/console` | Admin login, payments, plans, wallet accounts, Burmese, log out |
| `admin/support-and-owner-reset` | Support phone and an owner's one-time code |
| `admin/messages` | The sent list; a title needed; sending to one gym's members after a confirmation naming who and where, the count reached, each member's notification from Gymo, the form cleared; sending to every gym team |
| `store/plan-status-only` | Phone apps: the Gymo plan shows its status only, no prices or paying (Google Play rules) |

The files in `fixtures/` are made-up member lists for the import test.
