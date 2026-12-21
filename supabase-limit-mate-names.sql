-- Mate names: at most 20 characters (MAX_MATE_NAME_LENGTH in src/utils/mateName.ts).
-- Trims a new name, or a changed one, instead of refusing it, so a join never fails
-- halfway. Names already longer stay as they are until someone renames them
-- (saving picks re-sends the same name, which is left alone).
-- Undo: drop trigger limit_mate_name on family_members; drop function limit_mate_name();

create or replace function limit_mate_name()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' or new.name is distinct from old.name then
    new.name := btrim(left(btrim(new.name), 20));
  end if;
  return new;
end;
$$;

drop trigger if exists limit_mate_name on family_members;
create trigger limit_mate_name
  before insert or update of name on family_members
  for each row execute function limit_mate_name();
