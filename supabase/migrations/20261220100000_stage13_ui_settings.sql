-- Stage 13: site look & feel settings (loader, hero cursor reveal, sketch board) live in site_content as ui.*
alter table public.site_content drop constraint if exists site_content_ui_fmt;
alter table public.site_content add constraint site_content_ui_fmt check (
  key not like 'ui.%' or en is null or (
    char_length(en) <= 400 and en !~ '[<>"]' and (
      case
        when key in ('ui.loader.on','ui.reveal.on','ui.draw.on') then en in ('0','1')
        when key in ('ui.loader.bg','ui.loader.fg','ui.reveal.overlay','ui.reveal.color') then en ~ '^#[0-9A-Fa-f]{6}$'
        when key in ('ui.reveal.fgimg','ui.reveal.bgimg','ui.reveal.mask') then en ~ '^https://\S+$'
        when key = 'ui.loader.secs' then en ~ '^[0-9](\.[0-9])?$'
        when key in ('ui.reveal.size','ui.reveal.overlayop') then en ~ '^[0-9]{1,3}$'
        when key = 'ui.loader.name' then char_length(en) between 1 and 30
        else false
      end
    )
  )
);
