# Changelog

## [1.2.14] - 2026-12-30

### Added

- notes import history

### Fixed

- keep cursor in a planner item input after a note link

## [1.2.13] - 2026-12-27

### Added

- reminders for planner items

### Changed

- updated Axios, Vite and semver libs

## [1.2.12] - 2026-12-22

### Added

- link notes in planner items by typing '@'
- swipe gestures for the mobile sidebar and a mobile formatting toolbar for notes

### Changed

- improved mobile layouts
- updated planner digest time picker
- updated nginx in the Docker image and npm deps

## [1.2.11] - 2026-12-07

### Added

- timezone settings and automatic browser timezone detection
- planner digest config in settings

### Changed

- use preferences API for planner settings

### Fixed

- updated minimatch to fix security vulnerabilities

## [1.2.10] - 2026-11-30

### Added

- scan_images script that checks vulnerabilities

### Fixed

- set stable libs versions

## [1.2.9] - 2026-11-22

### Added

- content security policy in nginx config

### Fixed

- nginx version in dockerfile
- enable tests in ci

## [1.2.8] - 2026-11-19

### Added

- useNoteRoute hook and ability to open note by url

### Changed

- auth and browser sessions
- github workflows
- docker config
- pwa config

## [1.2.7] - 2026-11-14

### Added

- notes file attachments
- notes images preview
- notes editor line hotkeys

## [1.2.6] - 2026-11-11

### Added

- notes attachments api
- noteImage editor extension
- ability to insert and resize image in editor

## [1.2.5] - 2026-11-06

### Added

- duplicate and moveTo note actions
- trash status in notes editor menu bar
- pinned notes reordering
- hotkeys for notes
- refresh on visible

### Changed

- updated deps
- search modal

### Fixed

- useNoteFind hook
- notes editor task list

## [1.2.4] - 2026-10-23

### Added

- pinned notes panel
- pin / unpin actions
- restore action

## [1.2.3] - 2026-10-20

### Changed

- updated dependencies
- updated README

## [1.2.2] - 2026-09-12

### Added

- TtlCache util class

### Fixed

- Abort duplicated api requests
- Use cache for planner agendas and items

## [1.2.1] - 2026-09-07

### Added

- Recent notes history and navigation
- noteLink tiptap editor extension

### Fixed

- notes editor checkboxes styles

## [1.2.0] - 2026-07-26

### Added

- Single note find query feature
- Global notes search modal

## [1.1.11] - 2026-07-14

### Fixed

- Core: PWA config cache
- Core: GOOGLE_CLIENT_ID env var
- Mobile: notes focus
- Mobile: duplicates planner items on kewDown / blur race condition
- Planner: sunday selection when merge_weekends is true
- Settings: descriptions styles

### Added

- Settings: set password flow for google auth users without password

## [1.1.10] - 2026-05-24

### Fixed

- Fixed PWA service worker configuration bug

## [1.1.9] - 2026-05-10

### Fixed

- Planner items actions
- Notes: import, export, styles

## [1.1.8] - 2026-05-02

### Added

- Google OAuth2 support

## [1.1.7] - 2026-04-19

### Added

- useIsMobile hook

### Changed

- Planner items actions look
- Planner date selector look
- SettingsPlanner look
- Optimized docs screenshots

## [1.1.6] - 2026-04-14

### Changed

- Put copy and move actions into dropdown for weeky view
- Select new note after creation

### Fixed

- Fixed NotesEditor blocks issues
- Fixed agenda items counts
- Fixed nginx config for PWA

## [1.1.5] - 2026-04-14

### Added

- Screenshots for README

### Changed

- Updated README

## [1.1.4] - 2026-04-12

### Added

- Added merge_weekends setting
- Added weekly view for planner
- Added Toggle component

### Changed

- Updated nginx config for PWA
- Updated NotesEditor code

## [1.1.3] - 2026-03-29

### Added

- PWA config
- PWA icons

## [1.1.2] - 2026-03-24

### Added

- Notes Import API
- Notes Import in SettingsNotes
- Notes Import in Notes Folders actions dropdown

## [1.1.1] - 2026-03-15

### Added

- Ability to export notes as Markdown, HTML and PDF
- DrodownSubmenu for export options
- SettingsNotes page

## [1.1.0] - 2026-03-01

### Added

- Notes section and API
- Dropdown, TwoPaneLayout components

### Changed

- Refactored API structure
- Refactored contexts

## [1.0.5] - 2026-01-11

### Fixed

- Fixed not working january agenda fetching

## [1.0.4] - 2025-12-26

### Changed

- Use config.json for providing runtime vars instead of build time vars from .env
- It is actually breaking changes, but since nobody is using this project yet

## [1.0.3] - 2025-12-25

### Fixed

- Fixed vite vars and added github container workflow

## [1.0.2] - 2025-12-17

### Changed

- Use dark theme by default

## [1.0.1] - 2025-12-16

### Fixed

- Fixed username placeholder in sign-in form

## [1.0.0] - 2025-12-01

### Added

- Daily planner
- Monthly and custom agendas
- Responsive web interface
- Dark theme support
