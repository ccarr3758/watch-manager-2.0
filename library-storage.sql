insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types) values ('technical-manuals','technical-manuals',false,26214400,array['application/pdf']) on conflict (id) do nothing;
create policy "Second Era manuals read own" on storage.objects for select to authenticated using (bucket_id='technical-manuals' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "Second Era manuals upload own" on storage.objects for insert to authenticated with check (bucket_id='technical-manuals' and (storage.foldername(name))[1]=auth.uid()::text);
