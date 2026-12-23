/**
 * The database setup and its removal, bundled as text from supabase/ (esbuild `.sql` loader).
 *
 * The setup is one full file per schema version in supabase/versions; the plugin ships only the latest,
 * which sets up a new database and updates every released version in place (CLAUDE.md, "Versioned SQL").
 * tests/unit/core/sql.test.ts checks that this is the highest version.
 */
import setupSql from '../../../supabase/versions/cms.v5.sql';
import removalSql from '../../../supabase/cms.down.sql';

/** The schema version of SETUP_SQL: the N of supabase/versions/cms.vN.sql. */
export const SCHEMA_VERSION = 5;
export const SETUP_SQL: string = setupSql;
export const REMOVAL_SQL: string = removalSql;
