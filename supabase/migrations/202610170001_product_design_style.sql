alter table public.product_style
  add constraint product_style_selection_key unique (id, signature_suite_id, brand_id);

alter table public.product
  add column design_style_id uuid;

alter table public.product
  add constraint product_design_style_requires_suite
    check (design_style_id is null or signature_suite_id is not null),
  add constraint product_design_style_matches_suite_and_brand
    foreign key (design_style_id, signature_suite_id, brand_id)
    references public.product_style (id, signature_suite_id, brand_id)
    on update restrict on delete restrict;

create index product_design_style_idx on public.product (design_style_id);

grant select (design_style_id), update (design_style_id)
  on table public.product to service_role;
