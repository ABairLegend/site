-- Admin panel support. Admin is NOT a stored role: it is derived at request time
-- from the ADMIN_PHONES secret, so it cannot be granted through any API or SQL write.
ALTER TABLE profiles ADD COLUMN active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1));
CREATE INDEX IF NOT EXISTS profiles_created_idx ON profiles(created_at);
