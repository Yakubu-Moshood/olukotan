# Recovery

Unsaved work is mirrored to `recovery/unsaved.fountain` (the script) and `recovery/unsaved.data.json` (everything planned around it) after a short idle interval; the web app keeps the same copy in IndexedDB. On open, Olukotan offers recovery only when the copy is newer than and differs from what was saved. Declining keeps it as a draft in File → Drafts.

File → Backup writes a ZIP with the same file names as a project folder. Home → Restore a backup brings it back as a new project, and an unzipped backup also opens as a project folder on the PC. Backups made before 24 December 2026 (which used `project-data.json`) restore too.

Canonical saves are conflict-aware and recoverable: compare the expected modification time, flush a temporary file, retain the previous file as a short-lived backup, replace it, then remove the recovery snapshot. If the script or the planning file was changed by something else while the project was open, that version goes on screen and the writer's own becomes a draft ("My version") and an automatic backup; neither is overwritten. A missing primary screenplay stops project opening and directs the writer to recovery/versions; it is never replaced with a blank file.

Phase 2 should add a dedicated recovery browser, periodic named snapshots, and disk-full fault-injection tests.
