# Writing style

Write like a restrained sports management game. Use established games as a tonal reference without copying their text.

- Give concrete information in plain, concise sentences. Use competitive chess terms: boards, lineup, reserve, pairings, match points and board points.
- Name actions directly. State what happened and what the player can do next in errors and status messages.
- Remove subtitles, taglines and instructions that repeat the interface. Keep explanations where a rule or consequence needs one.
- Avoid marketing language, slogans, rhetorical questions and artificial enthusiasm. Avoid rhythmic triples, symmetrical sentences, dramatic contrasts and em dashes.
- Allow occasional dry humour when it suits the situation. Do not add jokes to errors or manufacture excitement around routine actions.
- Preserve numerical rules, source qualifications and the distinction between historical ratings and fictional game values.

Keep runtime wording in `dist/content.js`, grouped by screen. UI modules select and interpolate that content; callers escape user values before inserting them into HTML. Static shell and error-page text stays in its existing HTML. Sourced catalogue notes, trait definitions and player biographies stay with their existing content records; see [the biography data guide](data/README.md#player-biographies). Do not add narrative or tutorial literals to gameplay scripts.

Do not overwrite manually approved writing without explicit permission.
