-- The /go page's cat room is replaced by a new hub-only theme: Sunlit Realm.
update public.link_hub set theme = 'realm' where theme in ('catnap', 'lofi');
