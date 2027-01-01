-- Edit profile: a short bio and a location, shown on your profile.
alter table public.profiles
  add column if not exists bio text check (bio is null or char_length(bio) <= 160),
  add column if not exists location text check (location is null or char_length(location) <= 80);
