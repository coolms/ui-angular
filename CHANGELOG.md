# Changelog

All notable changes to `@coolms/ui-angular` are recorded here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

This file starts at the version named below, which is what the registry
currently serves. Earlier alphas are deliberately not reconstructed: entries are written
in the same commit as the work they describe, and inventing the ones that
predate this file would be a worse record than not having them.

## Unreleased

- **An editor can be fetched when its first file is opened** (`FileEditorRegistry.register(mime, { load })`, beside
  `{ component }`): it is known at once, so menus and pages offer it, and costs nothing until then. Two presses open one
  editor; one that cannot be fetched is said, and the next press tries again. **A descriptor's `component` may now be
  missing**: who reads it asks for `load` as well.
- **The context menu lives in `@coolms/core-angular` now** and is passed on from here under the same names: `ContextMenuComponent`,
  `ContextMenuService`, `EscCoordinatorService`, `KeyboardScopeService`, `capabilityStateOf`, `firstDisabling` and the types beside
  them. Nothing changes for whoever takes them from here. The editors, which this package itself uses, can open the same menu.
- Needs the `@coolms/core-angular` that has the context menu.

## 2.0.0-alpha.20 - 2026-12-31

Needs `@coolms/core-angular` 2.0.0-alpha.15 and `@coolms/ui-client` 0.1.0-alpha.37.

- **An editor can open a file where the person left it** (`EDITOR_PLACES`): the sheet, the cell, how far it was scrolled and the
  zoom, or the block of a text, kept on the server for the person and the file, apart from the file itself. An application
  provides it with `provideEditorPlaces()`; without it every file opens at its beginning. No file waits for the place, and
  every refusal passes without a word.

- **The dates of a list follow the person's date format, without the year in this year** (`DateTimeFormatService.row()`,
  `listDate()`, `listDateTime()`, the date cells of `cms-datagrid`): "22.12", "12/22" or "Dec 22", and "22.12.2025" for a day
  of another year. A row said "Dec 22" whatever the person had chosen, and a table wrote the year every time, by a formatter
  of its own, which is gone. The rule is `@coolms/ui-client`'s.

- **A person's date format is asked for as soon as a date is written** (`UserCalendarPreferencesService.ensureLoaded()`): the
  call asks by itself. The formatter relied on it, and where nothing else on the page asked, dates kept the installation's format.
  An answer that a newer question has overtaken is not taken.

- **The preview of a page stays black on white when the theme turns dark while it is open** (`cms-context-frame`): a page
  that sets no colours of its own was black on the dark ground until it was drawn again. A page with its own ground keeps it.

- **A list's menu refuses only what the server refused.** With a row selected, every action that names a right was drawn as
  refused, with the words "not allowed": the page had asked the server about its bulk action alone. It asks about the
  actions that take one row as well, so each has its own answer, and a refused one says the server's reason, or "You do not
  have access to do this." where there is none.

- **A list closed until the session is elevated hides the bar of its own actions with it.** The header's buttons stay.

- **A list of dynamic records that could not be loaded says so** (`dynamic-record-list`), in place of an empty grid: Elevate
  where the session is not elevated and that is what is missing, else Try again. Rows already read stay when only a further
  page fails. The host is told of the failure, with the refusal, and can ask the list to read again.

- **The space of a website is called "Website: " and its name** in the explorer, as the server calls it elsewhere.

- **A window keeps its form when the elevation ends** (`cms-elevation-cover`): one line inside any window that needs an elevated
  session. The window stays with everything typed in it, covered with "Elevate to continue"; once the session is elevated
  the cover goes and the focus returns to the field it was in. The header stays free, so the window still closes.

## 2.0.0-alpha.19 - 2026-12-28

There is a tag 2.0.0-alpha.18 with the same changes, and no package of that version.

- **A host page can say where a file is read and saved** (`EditorHost.address`), for a file that has no path among the
  person's own: one somebody shared, known by its id. An editor hands back the file with the changes made in it
  (`HostedEditor.withChanges`, asked for with `fileWithChanges()`), for a person whose save was refused. Without an
  address nothing changes.

- **The buttons at the foot of a page are all there on a narrow one**: they take more rows where they do not fit. The
  first ones lay outside the page before, out of reach.

- **A message in the corner stands above the buttons at the foot of a page.** "Process suspended" covered Resume for five
  seconds, and a press on the button closed the message instead.

- **The editors' toolbar row and bottom bar live in `@coolms/core-angular`** and are passed on from here under the same names, so
  the text editor can draw them too. Needs `@coolms/core-angular` 2.0.0-alpha.14.
- **The preferences of a person say how their numbers are written**: `UserCalendarPreferencesService.numberFormat` is one of
  `space-comma`, `point-comma`, `comma-point` and `apostrophe-point`, the sign between thousands first. A server that does
  not say it leaves `comma-point`.
- **A delete asks in one way**: "Delete Backup? This can't be undone.", as pages and files are asked about. It was
  "Delete "Backup"? This action cannot be undone." An action on one selected row names it without quotes too; an action
  with a note of its own keeps it.

- **Enter answers an input box once**: the box closed while the key was still down, the focus went back to the button
  that had opened it, and the same key press opened the box again.

- **One Reload on a list page**: the bar drew the list's own Reload beside the one its toolbar tree brings. The
  tree's stays, since it is the page's: on a page that feeds its grid and reads its rows only there, the list's own
  did nothing. A list whose tree has none keeps its own.

- **A shortcut leaves a key alone that a control has already taken** (`KeyboardScopeService`, `bindKeys`): Arrow Down on
  a filter's button or on "More" opened its menu, and a grid on the same page moved its selection with the same press.
  A key whose default was prevented on its way up reaches no binding with a host any more, one bound for controls
  included. The Esc coordinator still hears every Escape.

- **A locked text of the code editor cannot be changed at all**: a suggestion picked with the mouse from a list that was
  open when the lock came wrote its word all the same (CodeMirror asks `readOnly` for its commands, not for that).

- **An editor drawn in a page can save its content as a copy**: `HostedEditor.copy(name, folder?)` writes a new file, beside
  the one opened or in the folder given, never over a file, and answers where it is. The host offers it when someone else
  saved or deleted the file first, and shows what the copy left out (`HostedCopy.said`); an editor whose copy is composed
  from the file opened says so (`copyNeedsOriginal`). The code editor has it; an editor without it offers no copy, as before.
  `copyNameOffer(name)` gives the name to offer: the same name with "(copy)" in front of its ending.

- **"Save as a copy" of the code editor names the file the copy is made from** (`copyOf`). A server that
  does not know the field passes over it.

## 2.0.0-alpha.17 - 2026-12-24

- **What is typed while a save ran is not counted as saved**: the code editor and the ordered list (`app-ordered-builder`)
  keep what was sent apart from what stands on the screen, so a later change stays unsaved and is asked about on closing.
  Drawn in a host page, the code editor takes no typing until its save is answered.

- **A grid no longer counts rows that left the list**: rows kept selected through a reload (`reloadKeeping`, after an
  action that some rows refused) are let go when the reloaded list has none of them, an empty list included. The bar
  said "1 selected" over an empty table, and the next list to arrive had the row selected again.

- **A grid's link cell is a link only where a link may lead**: `http`, `https`, `mailto`, `tel`, or an address with no
  scheme, by the rule every client shares (`linkMayLead`, @coolms/ui-client 0.1.0-alpha.32). Any other shows its text.

- **One toolbar row for every editor** (`cms-toolbar-row`, `cmsToolbarEntry`): entries written as templates, as many as
  fit the row's width in order, cut at the end of a group (fittingEntries in @coolms/ui-client), the rest in a "..."
  menu as the same controls. Measured on the row's own width; an entry behind the menu keeps its width out of sight,
  so a cut never changes what it measures. Its menu is one of the app's floating menus (FloatingMenus), one open at a
  time; a list or a palette opened by a tool in it stands on it and does not close it.
- **An editor's bottom bar** (`cms-editor-statusbar`): the editor's own start (pages, sheet tabs) and end (the view),
  its mode (Ready, Edit), and one zoom control: a step down, the named zooms within the editor's range (and Fit where
  offered), a step up, by @coolms/ui-client's zoom steps. Needs @coolms/ui-client 0.1.0-alpha.31, which has `fittingEntries` and the zoom steps.

- **One list toolbar for every admin table** (a list page's bar): always drawn and always the same height, so selecting a
  row never moves the table; the row actions on the left always, off with why until the count fits ("Select a group",
  "Select one group"), with "N selected" and Clear beside them; the list actions (`selection: none`) and Reload on the
  right, with the grid's column picker, which left the table's header. With several rows selected the row menu offers
  one-or-more actions only. The rules are @coolms/ui-client's
  (`list-selection`, 0.1.0-alpha.30).

- **A lock on a bar's action follows elevation at once**: the bar asks its tree again the moment elevation starts or ends,
  from the same signal as the side menu and "Elevated until", so Invite user's lock goes with a grant and comes back
  when it ends, with no reload.

- **No Save on a file the person may only read**: the editor bar draws no Save, Save and close or Save as in view only
  (no write right), in the bar or in its narrow menu; there is nothing of theirs to save.

## 2.0.0-alpha.16 - 2026-12-20

- **An editor's bar can show where the file lives** (`trail`: Home, the section, each folder, as links before the
  file's name); a chosen link is handed to the host (`trailChosen`), which leaves the editor there. Hidden as narrow as a
  phone, where the name stays.

## 2.0.0-alpha.15 - 2026-12-19

- **The editor bar moves an editor between a window and the page**: `opening` ('window' or 'content') draws a button
  beside Close that hands `toggle-opening` to the host; without it nothing is drawn.

## 2.0.0-alpha.14 - 2026-12-18

- An editor drawn in a host page hands the host its own commands (`EditorHost.offer`), and the editor bar draws them: a Download menu beside the mode and Save; on a narrow screen one menu beside Close holds the downloads, the editor's further commands and the further ways to save.
- A split button can be a menu alone (`menuOnly`), with its own icon (`menuIcon`).

- **A lock says what elevating is for**: a locked Edit reads "Elevate to edit", in the bar and the row menu, where the
  server gives no sentence of its own.

- **The editor bar fits a phone**: the name is cut where it must be, the buttons stay on one line, large enough for a
  finger, and why a file is read only stands on a line of its own. On `@coolms/ui-client` 0.1.0-alpha.27.

- **A table's filter fields stay while its definition is read again**: the field, its words and the caret were lost each
  time, since the columns were drawn anew.

- **An action run per selected row can ask a question** (`bulk.ask` in its node: `field`, `label`, `labels`, `hint`,
  `maxLength`, `required`): the confirmation asks it once, and the answer is sent with every item in the request's body.
  `ConfirmDialogService.ask` is the same confirmation for a page of its own.

- **The split button's edge and focus ring fall back to the tokens' own values** where no theme is loaded.

- **The primary split button is filled as every primary button is**: with the accent and the text that reads on it. It was
  the only one in blue.

- **Days can be chosen again in a date-time range that has a value**: each day clicked was put back at once to the days the
  field held.

- **A range reads with "to", never an arrow**: the date, the time and the date-time range pickers join their two ends with the
  word, in the field and in the open panel, where a screen reader now reads it too.

- **A list page's actions follow the session's elevation**: after elevating, or after the elevation ends, the bar and the header
  ask the server for their actions again, so a lock does not stay on an action that is open now. `PageToolbarComponent` has
  `reloadTree()` for a page that draws the bar itself.
- **The zone line says the profile's zone only when it differs from the device's**: the date-time range picker's line
  reads "Times are shown in {zone}, as set in your profile.", and is left out when the device keeps the same zone.

## 2.0.0-alpha.13 - 2026-12-15

- **A section at the end of a tab**: the dynamic form takes `tabEnds`, templates by tab name, and draws each at the end
  of its tab, after the declared fields (a section that belongs to one tab but is no declared field).

- **The dual listbox's moves are chevrons**: add selected, add all, remove selected, remove all as single and
  double chevrons, each named by its words as tooltip and accessible name (the defaults now say "Add selected" and
  "Remove selected"); the lists take the width freed. In a narrow box (520px or less) the lists stack, the moves sit
  between them in a row, and the chevrons turn down and up.

## 2.0.0-alpha.12 - 2026-12-15

- **Drag and drop in the dual listbox** (`@coolms/ui-client` 0.1.0-alpha.19, now required): rows drag between the two
  lists, several selected at once (the preview counts them), the drop place drawn as a line; a touch drag starts on a
  long press so it never fights scrolling; a fixed row never drags. Click, buttons and keys stay as they were.
- **An orderable dual listbox** (`orderable`, off by default; a dynamic form takes it from the field's
  `widgetOptions.orderable`): the chosen list keeps the order the person sets, by dragging, by Move up and Move down,
  or by Alt with the arrows, Home and End; `chosenChange` gives it back in that order.
- The dual listbox keeps its selection when its own value comes back through the two-way binding.
- **The date-time range picker keeps the period's length when the start time moves**: the end moves by the same
  amount, into the next day past midnight, by the period core's own rule (`pickerReduce` of `@coolms/ui-client`
  0.1.0-alpha.18), so the admin's picker behaves as every other drawing of the period.

## 2.0.0-alpha.11 - 2026-12-15

- **A split layout action** (`@coolms/core-angular` 2.0.0-alpha.12, now required): an action a layout declares `split`, with
  `entries`, is drawn by the detail footer as the split button (Save, with Save and close behind its arrow); each
  entry is resolved with its own conditions and acts with its own id. Entries come through only with split, and a
  bar that does not draw a split (the page toolbar) lets its face act and offers no menu in its place.

## 2.0.0-alpha.10 - 2026-12-14

- **The date-time range field reads the period** (`@coolms/ui-client` 0.1.0-alpha.15, now required): compact, in
  the person's profile formats, never the device's ("9-11 Nov 2026", "9 Nov, 10:00-11:00"; a numeric profile shows each
  end in it), and named for a screen reader with the same period spoken. The profile date and time helpers the
  pickers use now come from the period, so every drawing shares one set of rules.

- **A text box that grows with its text** (`cmsAutoGrow` on a textarea): it starts at one line, grows as text is
  typed or set from code, shrinks back as text is removed, and stops at `cmsAutoGrowMax` lines when given (then it
  scrolls).

## 2.0.0-alpha.9 - 2026-12-14

- **An editor drawn in a host page** (`EDITOR_HOST`, `HostedEditor`, `HostedSaveRefused`): a page that draws the
  editor bar can draw an editor in place of its dialog. The editor draws only its body, tells the host of each change
  and of a file it cannot edit, and hands it a save over the version the host names. The code editor is the first:
  hosted, it saves over the version named (If-Match), answers the version written or the server's refusal (412,
  404), and follows the host's read only in place. As a dialog it is unchanged.

## 2.0.0-alpha.8 - 2026-12-14

- **An editor's bar** (`cms-editor-bar`): the file's name, why it is read only when it is, the switch between
  reading and editing where the person may edit, Save as a split button (Save and close and Save as behind its
  arrow, each refusal with its reason) and Close; Esc closes unless something inside the editor took it first. It
  draws the editor shell's state (`@coolms/ui-client`) and hands each press to its host as an `EditorBarCommand`.
- **A form's action menu and Dual Listbox field** (the dynamic form): an action that carries a menu is drawn as the
  split button, its further actions behind the arrow; a menu item sends the form with the action's name set to the
  item's id, the pair a native form posts. A `dualListbox` field is drawn as the Dual Listbox: its options from the
  data source (inline, or read from its route; a lazy source shows its first page), its value the list chosen in each
  option's own type. Needs @coolms/core-angular 2.0.0-alpha.11 or later.

## 2.0.0-alpha.7 - 2026-12-14

- **Split button** (`cms-split-button`, the design contract's `split-button`): the primary action, one press, and an
  arrow opening a menu of the further actions in the overlay layer (Save, with Save and close and Save as). Its state
  and keys are @coolms/ui-client's split button core; a refused primary or item stays pressable and reachable, says its
  reason and runs nothing, and a refused item keeps the menu open; busy says it is running and takes no second press.
  Needs @coolms/ui-client 0.1.0-alpha.12 or later.
- **No meta tone** (as decided on 2026-12-03 by the product owner): each colour has one meaning, and the purple meta tokens are not one. The kit uses none of them; a new check, `npm run lint:meta` (a CI job), fails on any use.
- **No dash as a separator in the words a person sees** (as decided on 2026-11-27 by the product owner): an empty choice reads as its words ("Select", "None", "Any", "Country"), not between dashes; a datagrid filter that holds nothing reads "Any module" (the column's label in sentence case, an abbreviation kept); the pane toolbar's refused action reads "Label: reason"; the empty states and hints say it in two sentences or with a colon. A new check, `npm run lint:ui-text`, reads the templates, their bound read attributes and the label-like inputs' defaults, and runs in CI.
- **A date in a list is drawn whole**: a `date`, `datetime` or `time` cell no longer truncates ("2026-07-30 …"), so its column takes the date's width. A column that sets `truncate` itself still decides.
- **A header never wraps** (components contract 0.23.0, `section-header`'s width rule): `cms-section-head` and `cms-page-header` are one line at every width. When the room runs short the description hides (`cms-section-head` gains `description`; `cms-page-header`'s subtitle is its), then the chips beside the title that the page says elsewhere (`data-said-elsewhere`, the host's to put on a chip; any other chip keeps its size), then the title is cut with an ellipsis down to 64px or all of it where shorter, then the primary stays as its icon (its label the tooltip and accessible name), and only where the icon does not fit does it move into More, first in its menu, the focus with it. Where even that leaves no room, the title stays at its least and the chips said only on the header are cut with an ellipsis, the last first, each down to about one character, its whole text its tooltip and accessible name: nothing wraps, hides or runs past the row. `cms-page-header` no longer puts its subtitle under the title or its actions on a row of their own; `[header-meta]` and `[header-actions]` keep their size.
- **The clock follows one order**: the one the installation locks, the person's own, the installation's default when it set one, the browser's own 12 or 24 hours, then the declared one (`clockInForce`, `browserClock`). With nothing chosen it was always the declared one. The interface language the settings answer is kept: dates were written in English after the first read.
- **`cms-page-header` is its own band again**: full width, the surface, 52px at least, 20px in from each side and a rule under it, the subtitle beside the title on a wide header, the actions on their own row on a phone -- as before the section head. Its actions stay the page's one primary (filled) and More (⋯) for the others; projected status controls (`[header-actions]`) sit before them. The primary and More are one part (`cms-section-actions`) shared with `cms-section-head`.
- **BREAKING: `cms-filter-chips` is gone; a list's filter is a menu button, `cms-filter-menu`** (the components contract's `filter-menu`; `CmsFilterChipsComponent` and `FilterChipOption` are no longer exported, `CmsFilterMenuComponent` and `FilterMenuOption` are). Inputs `label` ("Show"), `options`, `value`, `defaultValue` (the first choice when not given) and `iconOnly`; output `valueChange`. On the default choice a funnel icon; on any other that choice's name and a chevron with the accent, the button at most 176px wide and a longer name cut with an ellipsis (whole in its accessible name and title); with `iconOnly` (a phone's top bar, whose title says the choice) always the icon, with the accent when not the default. The menu is a single choice and opens with the current one focused; a second press or Escape closes it. Fewer than two choices: nothing is drawn. A value that names no choice reads as the default, and the host is told once.
- **The context menu takes a single choice**: an item with `checked` is a `menuitemradio` with `aria-checked`, a check mark on the current one; `openFrom` takes `focus: 'checked'` (the current choice, else the first) and the menu's accessible name (`label`). A menu whose items have no `checked` is drawn as before.
- **A menu moved into the window keeps the focus where the keys took it.** Opened from a button near the window's edge, a menu gave the focus a second time after it was moved and took back an arrow pressed at once; it is now given once per opening.
- Menu buttons and submenus from NaviGraph trees (components contract 0.18.0 and 0.19.0). In the page toolbar a node with children is a menu button: its shown children are its entries, each with its own state, and with none shown it is hidden, never an empty menu. In the context menu such a node opens a submenu beside its item (hover, click, Right or Enter; Left goes back), hidden the same way, disabled with the server's reason when the node is. An entry is named by its node's path, since entries can share an action (New's kinds are each `new-file`).
- **The files picker restarts a folder whose page link is no longer valid** (design-tokens 0.22.0, `file-picker`): `list` throws or emits the new `FilesPickerRestart` for the server's declared problem (`/errors/page-link-invalid`, 409), and the picker reads the folder's first page again, once, the selection kept by id. A second restart before a next page is read is the failure with Retry, never a loop; any other refusal is as before.
- **A section head, the components contract's `section-header`** (`cms-section-head`; `cms-section-header` stays the
  heading of a group inside a page). Row 1: the declared title, then the primary action (its icon and label, always
  shown; a split ▾ menu when it has entries) and More (⋯) for the section's other actions, a disabled one kept in the
  menu with the server's reason. Row 2: the section's context, projected through `[section-context]`, drawn only when
  something is projected. No divider lines. `fullWidth` spans a one-column page.
- **`cms-page-header` is the section head at full width.** Its title and its first `primary` action on row 1, every
  other action under More (`sectionActionsOf()`), the subtitle on row 2; `[header-meta]` and `[header-actions]` as
  before. It no longer draws a line under itself.
- **The page toolbar carries the server's reason for a disabled action** (`refusal`: the node's `disabledReasonText`,
  or "Not available right now" when it gives none), and emits the tree's title node (`titleChanged`: the label of the
  node whose action is `title`).
- **A chosen date format writes only dates before this year.** `row()` and `dayLabel()` keep the day and month for
  every date earlier this year, chosen format or not, as the components contract's date convention says.
- **The settings shell takes a head above its sections.** Content marked `cmsSettingsListHead` goes at the top of the
  list's column, above the filter and the sections (design-tokens' `settings-shell`, `head`): what a page shows of its
  subject whatever section is open, such as My Profile's avatar, colour and name card.
- **Full dates follow the date format a person chose.** `row()` and `dayLabel()`: when the person set their own date
  format (`UserCalendarPreferencesService.dateFormatChosen()`, read from the declared settings), a date older than the
  last week is written in it; otherwise in the interface language's form. Today, yesterday and the weekday stay words.
  The choice is read once the page starts: until it answers, a full date shows in the language's form, then in the
  chosen format. A reset (a sign-out) drops an answer still on its way.
- **A date format the installation locks counts as chosen.** `dateFormatChosen()` is true when the declared
  `dateFormat` is locked, else when the person set their own; an installation default that is not locked is no choice.
  The order: the installation's locked format, then the person's own, then the interface language's form.
- **A chat's date separator says its day as a list row does.** `DateTimeFormatService.dayLabel(iso)`: today in the
  interface language ("Today", "Сегодня"), and any other day by `row()`'s rule (yesterday, the weekday within the last
  week, the day and month, then the year), never in the date-format preference (an ISO date before).
- **A list row's date reads as the person reads it, in the interface's language.** `DateTimeFormatService.row(iso)`
  and the `appDateTime: 'row'` pipe mode: the time today (12- or 24-hour as the person set it), "Yesterday" in the
  interface's language (`Intl.RelativeTimeFormat`), the weekday within the week, the day and month within the year,
  and the date with its year before that, all in the person's time zone. `UserCalendarPreferencesService` gains the
  person's interface `language` (their region setting, else the platform's default locale).
- **A channel the server ends is asked for afresh, never with the token it held.** When the server unsubscribes a
  channel (codes 2000-2499), as it does when a person's access changed, `CentrifugoClientService` drops that channel's
  held subscription token and subscribes once more, so the token endpoint answers as the account is now: a refusal
  (403) ends it for good, and a channel ended again within 30 s is not asked again. When the server ends the
  connection (codes from 3000 up), the connection token and every held subscription token are dropped before the
  reconnect; a dropped network keeps them. centrifuge-js keeps a subscription token across unsubscribe, subscribe and
  reconnect and offers no public way to forget it, so `dropHeldToken` clears the field the SDK reads; a spec pins it
  against the real SDK.
- **A channel that comes back is announced, so a screen re-reads what it missed.** `resubscribed` names each channel
  whose subscription became active again after its first (a reconnect, or a fresh subscribe after a server
  unsubscribe), and `resubscribedTo(channel)` follows one. Nothing published meanwhile is replayed. The data grid's
  live list reads itself again (as for the server's `grid.refresh_required`), and the notification stream ticks.

- **The pane toolbar cuts nothing off at the row's edge, and More actions is always reached.** Where the row still cannot hold the rest and More actions once every numbered action has gone behind it, the actions with no overflow number go too, one by one from the end of the row back, the fewest that fit, and More actions lists them after the numbered ones, in the row's order. One action alone goes behind More actions where that alone saves room (one wider than an icon, such as one that keeps its label). As the design-tokens contract now states it; before, such a row was clipped.
- **What was refused for want of elevation runs again, once, after Elevate.** The state component's Elevate, once
  granted, runs the state's own action (its Retry) once, in place, so a screen in a dialog loads again where it is.
  Where the state offers no action, the page loads again where the shell can (`RELOAD_PAGE`), else the host is told
  (`elevated`), as before. A cancelled or failed prompt runs nothing.
- **A refused new folder and a refused copy say the server's words.** The directory picker's new-folder refusal and
  the code editor's save-as-copy refusal read `refusalWords` from `@coolms/core-angular`: a declared problem says its
  `detail`, anything else "Something went wrong. Try again." The picker's "Permission denied." and "A folder with
  that name already exists." and the editor's "A file with that name exists" are gone; the picker keeps the typed
  name. The peer dependency on `@coolms/core-angular` is now `^2.0.0-alpha.7`, the first release with the rule.
- **A context menu item a node disables for a reason is drawn disabled with the server's sentence.** `openFromNodes`
  reads a node's `disabledWhen` against the record, as the toolbar does: when it holds, the item is disabled and kept,
  and its refusal is the node's `disabledReasonText` as given, or `UNWORDED_REASON` ("Not available right now") when
  the node gives none. The reason's code is never turned into words here; never silently disabled.
- **`cms-pane-splitter` is a focusable separator with keys.** The host takes focus (`tabindex` 0) as
  `role="separator"`, `aria-orientation="vertical"`, with `aria-valuenow` the pane's width in px and
  `aria-valuemin`/`aria-valuemax` its limits; a new `ariaLabel` input names it.
  - ArrowLeft and ArrowRight move it by 16px (inverted for `side="end"`, as the drag is), Home and End take the pane
    to its limits, and Enter resets it like a double-click. Home and End no longer scroll the page.
  - A visible focus ring from `--cms-focus-ring`; the line shows as on hover while focused.
  - `widthChange` now also emits when a key that moved the splitter is released and after a reset (double-click or
    Enter), with the pane's width, so a host can save it. A held arrow emits once, on release.
  - A new `width` input sets the pane's width from outside (clamped to the limits), applied whenever it changes and
    winning over the `storageKey` width; null (the default) keeps today's behaviour.
  - A cancelled pointer (`pointercancel`) ends a drag like a release.

- **`cms-pane-toolbar`, the row of actions at the top of a pane** (contract component `pane-toolbar`). It knows no
  module: it takes `actions`, the server's NaviGraph nodes the host has a handler for, as
  `{ id, label, icon, group, overflow?, danger?, disabled?, reason?, busy? }[]`, a `label`, an optional `status`, and
  emits the chosen action's id on `(action)`.
  - One height, so every pane's row lines up: `row-height` with `space-2` above and below, the value of the design
    tokens' `pane-toolbar-height`, written out until a release of the tokens defines it.
  - Groups follow the order of their first action. A separator is drawn only between two groups that each still show
    an action: never leading, trailing or doubled, also when a whole group is behind More actions, and never in the
    menu.
  - Icons are Bootstrap Icons names, mapped by one table, `BOOTSTRAP_ICONS` with `iconForName(name)`. A name the
    table lacks shows the action's label alone, with no empty icon box, even while the other actions hide theirs.
  - Measured on its own width with a ResizeObserver, never the window's. Labels hide one by one, the fewest that let
    the row fit: by `overflow` number, the lowest first and those sharing a number together, then those of the
    actions with no number, from the end of the row back. Each action keeps its name and shows its hidden label as a
    tooltip. Only once every label is hidden do actions go behind "More actions", by the same numbers, never one
    alone; an action with no number never goes. As the row widens, everything comes back in the reverse order.
  - `overflow: 0` means menu only: the action is never drawn in the row, only behind More actions, first, at any
    width. More actions is drawn for it even when it is alone, its label takes no part in the giving way, and the
    rule that one action never goes behind More actions alone counts only the actions that could have stayed in the
    row. `menuOnly()` names them.
  - The icon table holds `file-earmark-code`.
  - The row is `cms-pane-toolbar--labels-partly-hidden` while some labels are hidden and some show (the contract's
    `labels-partly-hidden` state), and `cms-pane-toolbar--labels-hidden` once all are. An action whose label is
    hidden is `cms-pane-toolbar__action--bare`. `paneToolbarLayout()` names them in `bare`, in the order they hid;
    `labelSteps()` gives that order and `rowWidth()` the width of a row with some labels hidden.
  - More actions opens the kit's context menu, the actions behind it in overflow order with their icons and labels,
    danger as the node says.
  - One Tab stop; Left, Right, Home and End move inside; Down or Up on More actions opens its menu on the first or the
    last item.
  - A disabled action stays reachable with its `reason` as its tooltip; a busy one shows a spinner after the state
    delay. Neither emits.
  - The row carries `data-action` on each action, `data-pinned` on those with no overflow number, and `data-overflowed`
    on those behind More actions.

- **The context menu opens as a menu button's menu** (`ContextMenuService.openFrom(button, items, onAction, options)`):
  under the button, focus on its first or last enabled item, and back on the button when it closes. The menu is now
  `role="menu"` with `menuitem`s; Up, Down, Home and End move between its items, and Tab closes it.

- **`cms-files-picker`, for choosing files that already exist in the person's spaces** (contract component
  `file-picker`). It knows no API. The host gives the spaces and `list(space, path, cursor?)`, one page of a folder at
  a time, and receives the chosen entries, each with the space and path it was chosen in. `CmsFilesPickerService.open()`
  shows it in a modal dialog and resolves with the choice, or with undefined on cancel.
  - The selection holds across folders and spaces. A chip lists it, with Remove and Clear.
  - With a `budget` (`usedBytes`, `limitBytes`, and an optional `cost`), a file that would go over what is left is
    disabled, with that reason; the host's own `disabledReason` is shown first.
  - Confirm is disabled with nothing chosen, and while over budget.
  - The next page is read as the list nears its end.
  - A folder the person may not open (`FilesPickerDenied`) is shown as denied in place, and a failure shows the
    host's words (`FilesPickerFailure`) with Retry.
  - The list is a multi-select listbox: Up, Down, Home and End move; Enter opens a folder; Space ticks a file;
    Backspace goes up; Escape cancels.
  - Below the `md` breakpoint it takes the whole screen, with the footer at the foot.
  - Strings are the host's, through `translate(key, fallback, params)`.

- **Calendar preferences are read from the person's `region` settings.** `UserCalendarPreferencesService` takes the
  time zone, the date and time formats and the week start from `region`, and the default calendar from `calendar`,
  through `calendarPrefsFromSettings(settings)`, which a host can call on a settings answer of its own. A time zone of
  `automatic` is not a zone: it reads as `tz: null`, and `update()` takes a null zone as the person having none of
  their own, so a zone set back to `automatic` leaves the explicit one behind and the device's zone or the platform
  default applies. The keys `calendar` held before are
  no longer read.

- **`cms-datagrid` draws group headings.** Its `groupBy` input names a column: a heading row with a count each
  time that value changes from the row before. The rows must already be in that order, which is the data
  source's to do. A heading takes no selection or keyboard focus.

- **At a phone's width,** a page header puts its actions on their own row instead of over its title, and an explorer stacks its panels above and below the main area.

- **`UserCalendarPreferencesService.followDeviceZone(zone)`.** For a person whose time zone follows their device: dates are in that zone whatever the settings section answers, on every later read. Null puts the section's zone back.

### Changed
- Colour fallbacks follow the design tokens: muted text and the danger colour take the values they hold since v0.6.0.
- **The checkbox field widget is the kit's switch** (`.cms-toggle`), where it was Bootstrap's `form-switch`: the kit's global checkbox rules reset that switch's `background-repeat` and remove its knob when checked, so it drew two dots off and a tick on.

- `cms-settings-shell` stacks on a phone: below 600px the list sits above the pane, as wide as the screen and at most a
  third of its height, and the splitter hides. Side by side, the 260px list left the pane a few pixels at 390.

### Added

- `cms-state`'s action bound the Angular way: `actionLabel` and `(acted)`, so a template writes
  `actionLabel="Retry" (acted)="load()"` with no property of its own. The same action as `action` (`{ label, run }`):
  either form, or both, and a press runs `action` and emits `acted`. A denied state still offers none.

### Changed

- `app-empty-state` draws the state component's empty state (`cms-state kind="empty"`), its `hint` the description;
  what a page projects follows it. One icon per kind, as the state contract has it: `icon` is still accepted and no
  longer drawn. Superseded by `cms-state`.
- `cms-elevation-required` draws the state component's elevation state, with its Elevate flow. It still emits
  `elevated` to its host, as it always has, even where the shell can reload the page.
- `RELOAD_PAGE` lives in its own module (`ui/state/reload-page`), still exported from the error banner's: the error
  banner, the elevation state and `cms-state` read it without importing each other in a circle.

### Changed

- `app-loading` draws the state component's loading state (`cms-state kind="loading"`), its `label` the title:
  the spinner from the tokens in place of the old mark, seen only after the state delay. Every page that names it
  changes with no change of its own. Superseded by `cms-state`; it goes once nothing names it.

### Added

- `cms-state` (`StateComponent`), the UI contract's `state`: one component for every state a page, a card or a line
  of text can be in instead of its content. `kind` is loading, empty, error, denied or elevation-required; `title` and
  `description` are strings; `action` is an optional `{ label, run }` (Retry, or what an empty state suggests);
  `placement` is page, block or inline. A loading state turns a spinner drawn from the tokens (`--cms-spinner-*`),
  seen only after `--cms-state-delay`, so a fast read does not flash. Every kind is `role="status"` with
  `aria-live="polite"`. Given `error`, a refusal for want of elevation is shown as the elevation state, and its
  Elevate loads the page again where the shell provides `RELOAD_PAGE`, else `elevated` fires. Each token is read with
  a fallback equal to its value, so the component looks the same before the tokens that name it are installed.
- `elevateOnce()`, the Elevate flow `cms-elevation-required` and `cms-state` share: the prompt opens from the
  person's request only, and an elevation granted elsewhere counts.

### Removed

- `cms-settings-shell`'s `backLink` input, and the back link it drew above the page header. The page header is
  the one shared header; an object's settings now open in a modal over the object's own page, whose close button
  is the way back, and breadcrumbs lead back from a settings page. A consumer still binding `[backLink]` fails to
  compile, which is how it is found.

### Changed

- The LICENSE names its copyright holder in the form decided on 2026-10-23.
  The licence itself (MIT) is unchanged.

## 2.0.0-alpha.6 - 2026-10-22

### Fixed

- **The toast count badge's fallback is the token's own value.** The badge
  draws `var(--cms-accent-contrast, ...)`; the design tokens define that token
  from 0.3.0 as `accent-fg`, #1a1a1a, and the fallback said `#fff` -- white on
  the amber, 2.03:1, wherever the theme is absent. It is now #1a1a1a, 8.59:1.

### Security

- **Angular 22.2.3 for development and the tests.** Every `@angular/*`
  development dependency moves from 22.2.0 to 22.2.3 together, the version the
  admin already runs. 22.2.0's `@angular/router` carries two high advisories
  (denial of service in server-side rendering: GHSA-57xq-rjx2-v5xh,
  GHSA-62vg-58rm-qff7), fixed in 22.2.1. The peer ranges are unchanged
  (`^22.0.0`): an application still chooses its own Angular 22.

### Added

- **One toast stack for what was done and what arrived.** `ToastService` and
  `app-toast-outlet` now also draw arrivals: a `kind` (`ring`, `message`,
  `visitor`, `task`, `mail`, `bell`, the platform's notification kinds) gives
  the toast that kind's icon. A `groupKey` keeps one toast per key: a later
  `show` with the key updates it where it stands and starts its time again,
  and `closeGroup(key)` takes it away. Up to two `actions`, the first drawn
  as primary (`action` still works). A `count` is drawn when more than one
  arrived. A `persistent` toast stays until closed and is never pushed out;
  a ringing call (`kind: 'ring'`) is drawn as urgent and announced as an
  alert. A toast with an `open` has its title and message as a button of
  their own, so it opens by keyboard as well as by a click. At most four are
  shown, the oldest that is not persistent leaving first. Hovering a toast,
  or moving the focus into it, stops its clock. `show` returns the toast's
  id.
- A test of what a refused list shows, read from the rendered page alone
  (`datagrid-refused-list.spec.ts`): "Not available to you", no error banner and
  no Retry, for a refused definition and for refused rows. It reads no member of
  the component, so it also runs against the grid before that state existed, and
  fails there on what the page showed: "The list could not be loaded" with a
  Retry.

### Changed

- **Breaking: `engines.node` names exactly the Node lines CI runs.** It moves from
  `^22.22.3 || ^24.15.0 || >=26` to `^22.22.3 || ^24.15.0 || ^26.0.0`: Node 27
  and later are not declared until CI runs them. Within each line the floor is
  the highest one any package in the lockfile declares. CI checks both, from
  the matrix and the lockfile. The published code does not change.

- The toast stack sits at the bottom right (it was at the top right), the
  same place for every toast.

### Fixed

- The code editor never saves over a file whose read named no version.
  Such a file is shown and editable, the notice says its version could not
  be read, and Save offers the copy (written with overwrite off) instead of
  writing over the file. Before, it saved such a read without `If-Match`,
  so nothing could refuse a save over a newer version.

## 2.0.0-alpha.5 - 2026-10-15

Measured on the bundles: 120 runtime exports in alpha.4, 121 in alpha.5, none
removed. The one added: `VFS_NODE_WATCH`.

### Added

- A save names the version it opened. `VfsNodeDto.contentHash` carries a file's
  version to a reader who may read it; the code editor keeps the version the
  file was read at and sends it with its save (`If-Match`). When the server
  answers that the file changed meanwhile (412), the editor says so and offers
  to save the edits as a copy, written with overwrite off -- never over the
  file; when the file was deleted (404), it says so and offers the same copy,
  and the file is not made again. Once the file moved on, Save never goes to it
  again. A file that could not be read is not opened empty, and Save never
  writes it.
- `VFS_NODE_WATCH` and `VfsNodeChange`: what a host hands an editor so it hears
  at once that its file changed or went; the editor's own save, told apart by
  its version, is not reported back to it.

## 2.0.0-alpha.4 - 2026-10-14

Measured on the bundles: 107 runtime exports in alpha.3, 120 in alpha.4, none
removed. The 13 added: `KeyboardScopeService`, `bindKeys`, `controlOwnsKey`,
`ElevationRequiredComponent`, `DeclaredRowsNoticeComponent`,
`capabilityContext`, `capabilityRefusals`, `capabilityStateOf`,
`leastCapabilities`, `refusalPhraseOf`, `declaredRowsSource`,
`CAPABILITIES_CONTEXT_KEY` and `CAPABILITY_REFUSALS_CONTEXT_KEY`.

### Added

- The topmost overlay owns the keyboard. `KeyboardScopeService` keeps one stack
  of layers -- the page, every open CDK dialog in the order it opened, and any
  surface pushed with `pushLayer()` -- and one document listener: a key reaches
  only the bindings whose host lies in the topmost layer, last bound first, so
  no shortcut of a view fires while a dialog, an editor or a menu is open over
  it. `bindKeys(handler, options)` binds a component's shortcuts to its own
  layer and unbinds them on destroy. A key from an overlay that is no layer (a
  menu, an autocomplete), or under a modal opened without the Dialog service,
  reaches no page binding. The ESC coordinator and the data grid go through it;
  the context menu is a layer while it is open.
- A focused control keeps the keys that work it: `controlOwnsKey(el, event)`.
  A form field of any kind (text, select, contenteditable, checkbox, radio,
  range) takes every key, and a button, a link or a control role takes Space
  and Enter, which press it. A binding takes them anyway only with
  `inControls: true`.
- `ElevationRequiredComponent` (`cms-elevation-required`): what a page or
  section shows in place of its content after a read refused for want of
  elevation -- "This section needs an elevated session", and an Elevate button,
  the only thing there that opens the prompt. It emits `elevated` once the
  session is elevated, and the host loads again. A toast can carry one action
  button (`ToastAction`), e.g. "Elevate".

- A disabled action says how many of the selection refuse it.
  `capabilityRefusals()` counts, per action, the selected subjects that answer
  `denied`, out of every one selected; `capabilityContext()` publishes it beside
  the least state, under `_capabilityRefusals`. The page toolbar and the context
  menu put it in a denied action's title and screen-reader text: "not allowed
  for 2 of 5 selected items", or "not allowed for the selected item".

- A grid's rows can come from where its definition declares they do.
  `DataGridConfig.rows` carries the declared list action, its operation, what
  it comes to for the caller (`allowed` / `elevate` / `denied`) and its query
  style (`rql` / `none`). `declaredRowsSource()` reads the rows from that
  operation and nowhere else -- `rql`: the grid's page, limit, sort and one
  `filter` per RQL expression; `none`: one GET -- drops answers a later
  request superseded, keeps a request that came before the definition, and
  fetches nothing for `elevate` or `denied`. `DeclaredRowsNoticeComponent`
  shows those states (the elevation notice; "Not available to you"; the
  server's words) instead of an empty grid.
- `DataGridComponent` emits `configLoaded` with each definition it reads,
  BEFORE it first asks for rows, and reads a definition that declares its rows
  again when elevation is granted, dropped or expires.
- A navi node that names a `capability` (a declared action's name) takes its
  state from the page's subjects, on the toolbar and in the context menu
  alike: `denied` disables it -- it stays put, so a bar does not reflow as the
  selection changes -- and `elevate` locks it: drawn with a lock, its title
  saying it needs an elevated session -- as does a visually hidden phrase after
  its label, for a screen reader -- its click emitted as before (what a locked
  action does is the page's). No answer leaves the node as it was.
  `ToolbarAction.locked` and `ContextMenuItem.locked` carry it.
- `leastCapabilities(subjects)` turns a selection into one state per action
  -- the least across the subjects (`denied` < `elevate` < `allowed`) -- for a
  page to publish as `_capabilities` (`CAPABILITIES_CONTEXT_KEY`), and
  `capabilityStateOf(meta, context)` reads a node's state from it. A subject
  with no answer, or an empty one (an empty map arrives as JSON `[]`), does not
  vote; a key missing from a non-empty answer, or a state not recognised, is
  `denied`.
- `VfsNodeDto.capabilities`: what each declared node action comes to for the
  caller on that node, as the server sends it.

### Changed

- A confirmation of what cannot be undone opens with Cancel focused
  (`cdkFocusInitial`): the delete dialog, and the shared confirm when it is
  `danger`. Enter or Space then presses Cancel.
- Every focus indicator is a 2px ring in `--cms-focus-ring`, 3:1 against what
  surrounds it (the fallback is the admin theme's light value, `#7c4d00`):
  fields draw their edge plus a 1px ring, toggles a 2px gap and then a 2px ring.
  The edges of the field controls the kit draws itself -- the tag input, the
  multi-option and lazy selects' triggers and searches, the cron form's inputs,
  the colour field's swatch and the range pickers' trigger -- take
  `--cms-border-control` (3:1 or better on every surface in both schemes);
  buttons keep `--cms-btn-border`. The page toolbar's danger button takes the
  danger red for its edge and the danger text colour for its label, and the
  active button's edge the selection's text colour. The literal text fallbacks
  follow the theme's muted (`#69707c`) and secondary (`#525a66`) values.
- `FormRenderService.preview()`, a read sent by POST as a builder's draft
  changes, carries `BACKGROUND_REQUEST`, so a refusal never raises an elevation
  notice at every debounce tick. On an installation that cannot elevate,
  Elevate says "Elevation isn't available here. Ask an administrator." instead
  of doing nothing visible.
- Requires `@coolms/core-angular` `^2.0.0-alpha.5` (`BACKGROUND_REQUEST`,
  `isElevationRefusal`).

### Fixed

- A grid whose definition is refused with a plain 403 -- one the elevation
  stamp does not mark, so elevating would not change it -- says "Not available
  to you" (`accessDenied()`, `data-test="datagrid-denied"`, announced as a
  status). It showed "The list could not be loaded" with a Retry that could
  only be refused again. The same holds for the grid's own rows request, and
  nothing of the list shows beside it (no table, no "Loading more"). A 403 stamped as needing elevation still offers
  elevation, and any other failure still shows the error.
- A section refused for want of elevation drew nothing: the explorer layout
  rendered only from a layout that loaded, and its read had no error branch.
  It now tracks the read (loading, ready, elevation, error): the elevation
  notice for a stamped refusal, the readable reason with a Retry for any other
  failure, and the footer only with the content it counts. The data grid shows
  the same notice when its definition or its rows are refused for want of
  elevation; its error texts are readable sentences, and Retry reads the
  definition again when that is what failed.
- An icon-only locked button had the hidden phrase as its whole accessible
  name -- "(needs an elevated session)", without the action. Where no label is
  drawn the phrase now carries the action's name ("Permissions (needs an
  elevated session)"), and after a drawn label the reason alone.
  `ToolbarAction.title` is the action's own title again; the tooltip adds
  " -- needs an elevated session" for a locked action.
- The README counted 104 of 147 modules as exported; it is 109 of 152.

## 2.0.0-alpha.3 - 2026-09-27

### Added

- `VfsWriteAccessService` and `FormRenderService` are public: 2.0.0-alpha.2
  exported neither, so a package importing `VfsWriteAccessService` from the
  published build failed to compile (TS2305) -- dtmpl-angular's first CI run
  stopped on exactly that. Measured on the bundles: 104 runtime exports in
  alpha.2, 107 in alpha.3 (these two and `SlotComponent`), none removed.
- `TabStripComponent` handles overflow: the strip is one row, and the tabs that
  do not fit its width go behind a "more" button (three vertical dots) at the
  right end, in a menu; picking one selects it. The active tab is always in the
  row -- when the host activates a tab that did not fit, it takes the place of
  the last visible one. Fit is measured from the DOM and re-measured on every
  width change; a strip that fits renders as before.

### Changed

- The selected family: a selected wash reads `--cms-selected-light` and the
  text on it `--cms-selected-text` (the page toolbar's pressed button, the
  view switcher, the accordion's open header, the directory and tree
  pickers' rows, the multi-option's checked option); the foreground on a
  solid selected mark reads `--cms-selected-fg` (the wizard's step index,
  the dynamic layout's step number). The host theme aliases each to the
  accent's tier and refuses a selected fill whose text names another family.
- Every selection mark reads `--cms-selected`, the host theme's token for
  "this one is selected", instead of `--cms-accent`: the tab strip's underline,
  the dynamic layout's form tabs and wizard step, the wizard's step index, the
  page toolbar's pressed button, the view switcher's active button and the
  explorer accordion's open section. The theme aliases the token to the accent
  today; a rule that named the accent could not be re-themed apart from the
  buttons. Checked controls (the range picker's toggle) keep the accent: a
  switch that is on is not an item that is selected.
- `TabStripComponent` underlines the active tab in `--cms-accent`, the colour
  of every "you are here" mark and primary action in the admin, instead of the
  blue `--cms-primary`; the underline sits on the strip's rule rather than
  above it.
- `SlotComponent` (`<app-slot key="..." [inputs]="...">`) is public. It renders
  whatever `ComponentRegistry` holds under a key and was reachable only through
  the explorer and list layouts; a feature page that opens a slot of its own,
  such as the profile page's `profile.tab`, imports it directly now.
- Declares `bugs` so a page imported from this package, and the catalogue,
  know where a correction is filed. The registry filled the gap from GitHub when
  the manifest was silent; the declared field is the one that holds on any
  registry.

### Fixed

- The README counted 101 of 146 modules as exported; it is 104 of 147.

## 2.0.0-alpha.2 -- 2026-09-03

**A pre-release, carrying no compatibility promise.** Published under the
`alpha` dist-tag.

The UI kit: the data grid, server-declared dynamic forms, page scaffolding,
dialogs, pickers, and the chrome an administrative surface is built from. It
sits above `@coolms/core-angular`, which owns the session, the manifest and the
theme -- the kit draws, core knows.

### Fixed

- **Eleven optional peers were imported at the top of the bundle**, which made
  the `optional` declaration untrue: ng-packagr emits one fesm bundle with no
  code splitting, so a top-level import has to resolve for every consumer while
  `optional` tells npm not to install it. Installing the kit alone produced a
  package that could not build, and nothing reported it.

  The CodeMirror packages and `centrifuge` are now fetched on demand, and the
  rich-text field loads `@coolms/editor-angular` through a deferred block. A
  consumer who uses neither the code editor nor the realtime client installs
  neither.
- `@codemirror/state` was imported and never declared at all. It is now an
  optional peer beside the others.
