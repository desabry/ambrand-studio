-- Stage 17: hero fake 3D (ui.hero.f3d.*)
alter table public.site_content drop constraint if exists site_content_ui_fmt;
alter table public.site_content add constraint site_content_ui_fmt check (
  key not like 'ui.%' or en is null or (
    char_length(en) <= 400 and en !~ '[<>"]' and (
      case
        when key in ('ui.loader.on','ui.reveal.on','ui.draw.on','ui.trans.on') then en in ('0','1')
        when key in ('ui.loader.bg','ui.loader.fg','ui.reveal.overlay','ui.reveal.color','ui.trans.color','ui.trans.accent','ui.trans.textcolor','ui.hero.color') then en ~ '^#[0-9A-Fa-f]{6}$'
        when key in ('ui.reveal.fgimg','ui.reveal.bgimg','ui.reveal.mask','ui.site.icon','ui.hero.image','ui.hero.video','ui.hero.f3d.src','ui.hero.f3d.depth') then en ~ '^https://\S+$'
        when key in ('ui.loader.secs','ui.trans.secs') then en ~ '^[0-9](\.[0-9])?$'
        when key = 'ui.hero.f3d.inv' then en in ('0','1')
        when key in ('ui.reveal.size','ui.reveal.overlayop','ui.hero.f3d.str') then en ~ '^[0-9]{1,3}$'
        when key = 'ui.hero.mode' then en in ('none','color','image','video','3d')
        when key = 'ui.loader.name' then char_length(en) between 1 and 30
        when key = 'ui.trans.text' then char_length(en) between 1 and 30
        when key = 'ui.trans.style' then en in ('curtain','stacked','fade','blinds','circle','split')
        when key = 'ui.trans.dir' then en in ('up','down','left','right')
        else false
      end
    )
  )
);
