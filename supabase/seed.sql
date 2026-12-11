-- Optional sample catalogue. Re-running does not overwrite products already edited in Supabase.
insert into public.products (id,name,description,category_id,selling_price,stock_quantity,image_url,is_active,is_archived,is_sample,created_at,updated_at)
values
('glow-cream','Glow Daily Moisturiser','A lightweight daily moisturiser that leaves skin feeling soft and hydrated.','skincare',42000,12,'https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=900&q=80',true,false,true,now(),now()),
('radiance-serum','Radiance Vitamin C Serum','A brightening serum for a fresh, dewy-looking complexion.','skincare',58000,7,'https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?auto=format&fit=crop&w=900&q=80',true,false,true,now(),now()),
('soft-matte-lipstick','Soft Matte Lipstick','Comfortable, richly pigmented colour for all-day wear.','lipsticks',28000,16,'https://images.unsplash.com/photo-1586495777744-4413f21062fa?auto=format&fit=crop&w=900&q=80',true,false,true,now(),now()),
('everyday-palette','Everyday Eye Palette','Versatile warm neutral shades for everyday looks.','makeup',65000,4,'https://images.unsplash.com/photo-1512496015851-a90fb38ba796?auto=format&fit=crop&w=900&q=80',true,false,true,now(),now()),
('blush-perfume','Blush Eau de Parfum','A graceful floral fragrance with a soft, lasting finish.','perfumes',85000,8,'https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&w=900&q=80',true,false,true,now(),now()),
('nourish-hair-oil','Nourish Hair Oil','A silky blend to help smooth and nourish dry hair.','hair-care',35000,10,'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=900&q=80',true,false,true,now(),now()),
('shea-body-lotion','Shea Body Lotion','Rich shea moisture for comfortable, supple skin.','body-care',39000,6,'https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?auto=format&fit=crop&w=900&q=80',true,false,true,now(),now()),
('soft-brush-set','Soft Brush Set','A practical set of soft brushes for a polished makeup routine.','beauty-accessories',52000,9,'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=900&q=80',true,false,true,now(),now())
on conflict (id) do nothing;
insert into public.product_costs (product_id,cost_price)
values ('glow-cream',26000),('radiance-serum',35000),('soft-matte-lipstick',16000),('everyday-palette',40000),
('blush-perfume',54000),('nourish-hair-oil',21000),('shea-body-lotion',23000),('soft-brush-set',30000)
on conflict (product_id) do nothing;
