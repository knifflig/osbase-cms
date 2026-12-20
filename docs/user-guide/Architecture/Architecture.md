---
title: Architecture
description: "How SupaBase CMS is built, in the twelve arc42 sections: goals, parts, runtime, deployment, decisions, tests and risks."
draft: false
order: 5
---
This section describes how SupaBase CMS is built and why. It is for developers and contributors who change the plugin or the setup SQL, and for coding agents that work in the repository.

You do not need it to use the CMS. To write and publish notes, start with the [[Tutorials]]. To look up a property, a setting or a view, use the [[Reference]].

The pages follow the twelve sections of [arc42](https://arc42.org):

1. [[Introduction and goals]]: what the project adds to SupaBase Jump, who it is for, and the quality goals.
2. [[Constraints]]: the limits set by SupaBase Jump, Obsidian and Supabase, and the project rules.
3. [[Context and scope]]: the systems around the CMS and what passes between them.
4. [[Solution strategy]]: the few ideas the whole design rests on.
5. [[Building block view]]: the plugin's folders, the database objects, the settings and the properties.
6. [[Runtime view]]: what happens when a note syncs, the settings change, a command runs or a website asks for an address.
7. [[Deployment view]]: where each part runs, how it is installed and released, and the development environment.
8. [[Crosscutting concepts]]: rules that apply everywhere: addresses, links, access, media, errors, logging.
9. [[Architecture decisions]]: every design decision with its reason.
10. [[Quality requirements]]: the quality goals as tests, with the test levels and coverage rules.
11. [[Risks and technical debt]]: known limits, open questions and what is not built yet.
12. [[Glossary]]: the terms these pages use.

Paths such as `src/core/errors.ts` are files in the [plugin's repository](https://github.com/knifflig/obsidian-supabase-cms).
