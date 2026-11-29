-- Grant execute permissions on vector RPCs to service_role for local CLI ingestion (scripts/ingest.ts).
grant execute on function public.match_doctrine_chunks(vector(768), float, int, text) to service_role;
grant execute on function public.match_questions(vector(768), float, int, text[]) to service_role;
