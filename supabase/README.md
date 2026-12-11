# Supabase setup and existing-data migration

## Configure the project

1. Create a Supabase project and copy its project URL and anon/publishable key into a local `.env` based on `.env.example`. Never put a service-role key in the app.
2. Run `supabase/migrations/20261126000100_shop_backend.sql` in the Supabase SQL Editor, followed by `supabase/migrations/20261130000100_dynamic_product_categories.sql` and `supabase/migrations/20261202000100_publish_categories_realtime.sql`. Do not edit the already-applied initial migration to add categories. If you prefer the CLI, initialize Supabase CLI configuration with `supabase init`, link your project, and run `supabase db push`.
3. Optionally run `supabase/seed.sql` to add the demo catalog. It inserts sample records only when their IDs do not already exist.
4. In Authentication settings, choose whether email confirmation is required and configure your production email sender before launch.
5. Create the first customer through the app. In the SQL Editor, verify that `customer_profiles` has the matching Auth user ID, then promote that account using an administrator session:

   ```sql
   update public.customer_profiles
   set role = 'owner', updated_at = now()
   where id = 'AUTH_USER_UUID_FROM_THE_AUTH_USERS_PAGE';
   ```

   The profile role is not writable by app users. Do not expose the Supabase SQL editor or service-role credentials to customers. To remove owner access, set the role back to `customer` from an administrator session.

The migration creates the public `product-images` bucket. The owner product form can choose a photo and upload it to this bucket; only owner profiles can upload, replace, or delete bucket files. The form also accepts an existing image URL. An administrator can upload images through the Supabase Storage dashboard as well.

The forward category migration preserves the seven existing category IDs and product assignments, replaces the fixed category check with a foreign key, and enables public category reads. Only authenticated accounts whose database profile has `role = 'owner'` can manage categories through owner-checked RPCs. Existing app catalog behavior uses the original seven categories until the migration has been applied; category management displays an unavailable message in that state.

## Existing local products and orders

The app no longer writes the old `tendo-shop-state-v1` AsyncStorage snapshot. It does not delete that key or automatically upload it. This avoids turning demo orders under the shared `local-customer` identity into customer records or exposing order data. Keep the old app data until you have reviewed it.

For a clean setup, seed the sample catalog with `supabase/seed.sql`, then edit the products in the owner screen. For real local products, have the owner review names, categories, UGX prices, costs, image links, expiry dates, and physical stock before adding them in the owner screen (or preparing a separately reviewed SQL import). Do not import old stock counts without reconciling sales made since that snapshot.

Do not import legacy orders as-is. First map each historical customer to an actual Auth user, verify order snapshots and stock effects, and decide whether those orders should participate in live inventory and status workflows. If historical reporting is needed, archive a read-only export separately or create a reviewed migration that records snapshots without applying stock a second time. This implementation intentionally leaves the legacy device snapshot untouched for that review.

## Security and checkout behavior

- All exposed tables have RLS. Anonymous customers can read only available product rows; product cost data lives in a separate owner-only table.
- Customers can read their own orders and order items. Order creation is only through `place_order`, which authenticates the customer, checks current stock while locking product rows in stable order, snapshots prices and product names, deducts stock, and records the order in one transaction. A per-customer checkout token makes retries idempotent.
- Owner-only RPCs enforce the existing status transitions. Unpaid and payment-pending orders can be cancelled before delivery, with stock restored exactly once. Paid orders cannot be cancelled until a refund workflow exists; the RPC returns a clear error. Delivered orders cannot be cancelled. Payment is recorded only after owner confirmation.
- Mobile Money is only a payment-method selection. It starts pending; COD starts unpaid. There is no Mobile Money provider integration.
- The app caches the public catalog and the current signed-in user's orders for read-only offline viewing. Checkout and owner changes require a working Supabase connection; cached state never authorizes writes.

## Manual smoke-test sequence

1. Create a customer account on device A, confirm email if enabled, then sign in. Sign out and sign in on device B with the same account to confirm identity works across devices.
2. Create a separate account for the store owner, promote only that account with the administrator SQL above, and sign in on device A. Verify an ordinary customer sees the owner sign-in-required view and owner RPCs reject that user.
3. On the owner device add or edit a product. On a customer device, wait for the Realtime update or reopen the shop and verify the same name, price, visibility, and stock appear.
4. Sign in as two different customers on separate devices. Set a product's stock to 1 and try to order that item on both devices at nearly the same time. At most one order should succeed; the other should get the server's out-of-stock response. Verify the one order has a UGX 5,000 delivery fee and item snapshots.
5. As owner cancel an unpaid order and a payment-pending order. Verify stock returns once for each, and repeated cancellation is rejected. Confirm payment on a separate eligible order, then attempt cancellation and verify the RPC returns `Paid orders require a refund workflow before cancellation.` without changing its status or stock. Verify a delivered order cannot be cancelled.
6. Place one COD and one Mobile Money selection. Verify they start unpaid and pending respectively; confirm payment as owner and verify each becomes paid. No provider payment should occur.
