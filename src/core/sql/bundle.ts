/** The database setup and its rollback, bundled as text from supabase/ (esbuild `.sql` loader). */
import setupSql from '../../../supabase/cms.sql';
import removalSql from '../../../supabase/cms.down.sql';

export const SETUP_SQL: string = setupSql;
export const REMOVAL_SQL: string = removalSql;
