import React, { useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useShop } from '../data/store';
import type { SavedAddressInput } from '../types/commerce';
import { colors, radii, spacing } from '../theme/tokens';
import { PillButton, SafeAreaScrollView, pageStyles } from '../components/ui';

const emptyDraft: SavedAddressInput = { label: '', fullName: '', phone: '', address: '', area: '', instructions: '' };

export default function AddressesScreen() {
  const { user, addresses, customerDataReady, customerDataError, secureAddressStorageAvailable, saveAddress, deleteAddress } = useShop();
  const [draft, setDraft] = useState<SavedAddressInput>(emptyDraft);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const beginAdd = () => { setDraft(emptyDraft); setEditingId(undefined); setMessage(null); setFormOpen(true); };
  const beginEdit = (id: string) => {
    const address = addresses.find((item) => item.id === id);
    if (!address) return;
    const { id: _id, ...values } = address;
    setDraft(values);
    setEditingId(id);
    setMessage(null);
    setFormOpen(true);
  };
  const setField = (field: keyof SavedAddressInput, value: string) => setDraft((current) => ({ ...current, [field]: value }));
  const save = async () => {
    setSaving(true);
    setMessage(null);
    const error = await saveAddress(draft, editingId);
    setSaving(false);
    if (error) { setMessage(error); return; }
    setFormOpen(false);
    setDraft(emptyDraft);
    setEditingId(undefined);
  };
  const remove = (id: string) => Alert.alert('Delete this address?', 'This saved delivery address will be removed from this account on this device.', [
    { text: 'Keep address', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => { void deleteAddress(id).then((error) => setMessage(error)); } },
  ]);

  return <SafeAreaScrollView contentContainerStyle={styles.content}>
    <Pressable accessibilityRole="button" onPress={() => router.back()}><Text style={styles.back}>‹ Back</Text></Pressable>
    <Text style={pageStyles.eyebrow}>DELIVERY DETAILS</Text>
    <Text style={pageStyles.title}>Address Book</Text>
    {user ? <Text style={styles.description}>Saved addresses are encrypted on this device and kept separate for this signed-in account.</Text> : <View style={styles.notice}>
      <Text style={styles.noticeText}>Sign in to save delivery addresses to your account.</Text>
      <PillButton title="Sign in / Sign up" onPress={() => router.push({ pathname: '/auth', params: { returnTo: '/addresses' } })} />
    </View>}
    {user && !customerDataReady ? <Text style={styles.description}>Loading saved addresses…</Text> : null}
    {user && customerDataReady && !secureAddressStorageAvailable ? <View style={styles.notice}><Text style={styles.noticeText}>{Platform.OS === 'web'
      ? 'Address saving is unavailable on web. Your delivery details can still be entered manually at checkout.'
      : customerDataError ?? 'Secure address storage is unavailable on this device. Existing saved addresses are not removed; you can still enter delivery details manually at checkout.'}</Text></View> : null}
    {customerDataError ? <Text style={styles.error}>{customerDataError}</Text> : null}
    {message ? <Text accessibilityRole="alert" style={styles.error}>{message}</Text> : null}

    {user && customerDataReady && secureAddressStorageAvailable ? <>
      <View style={styles.sectionHeading}><Text style={styles.sectionTitle}>Saved addresses</Text><Pressable accessibilityRole="button" onPress={beginAdd} style={styles.addButton}><Text style={styles.addText}>Add new</Text></Pressable></View>
      {addresses.length === 0 ? <View style={styles.empty}><Text style={styles.emptyTitle}>No saved addresses yet</Text><Text style={styles.description}>Add your delivery details once and select them during checkout.</Text></View> : addresses.map((address) => <View key={address.id} style={styles.addressCard}>
        <Text style={styles.addressLabel}>{address.label}</Text>
        <Text style={styles.addressName}>{address.fullName} · {address.phone}</Text>
        <Text style={styles.description}>{address.address}, {address.area}</Text>
        {address.instructions ? <Text style={styles.description}>Instructions: {address.instructions}</Text> : null}
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" onPress={() => beginEdit(address.id)} style={styles.editButton}><Text style={styles.editText}>Edit</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => remove(address.id)} style={styles.deleteButton}><Text style={styles.deleteText}>Delete</Text></Pressable>
        </View>
      </View>)}
    </> : null}

    {formOpen && user && secureAddressStorageAvailable ? <View style={styles.form}>
      <Text style={styles.sectionTitle}>{editingId ? 'Edit address' : 'Add an address'}</Text>
      <AddressField label="Address label" value={draft.label} onChangeText={(value) => setField('label', value)} placeholder="Home, work, etc." maxLength={40} />
      <AddressField label="Full name" value={draft.fullName} onChangeText={(value) => setField('fullName', value)} placeholder="Recipient name" maxLength={80} />
      <AddressField label="Phone number" value={draft.phone} onChangeText={(value) => setField('phone', value)} placeholder="e.g. 07XX XXX XXX" keyboardType="phone-pad" maxLength={32} />
      <AddressField label="Delivery address" value={draft.address} onChangeText={(value) => setField('address', value)} placeholder="Building, street, or landmark" maxLength={180} multiline />
      <AddressField label="Area or neighbourhood" value={draft.area} onChangeText={(value) => setField('area', value)} placeholder="Delivery area" maxLength={80} />
      <AddressField label="Delivery instructions (optional)" value={draft.instructions} onChangeText={(value) => setField('instructions', value)} placeholder="Helpful directions" maxLength={120} multiline />
      <PillButton title={saving ? 'Saving securely…' : editingId ? 'Save changes' : 'Save address'} disabled={saving} onPress={() => void save()} />
      <Pressable accessibilityRole="button" disabled={saving} onPress={() => { setFormOpen(false); setMessage(null); }} style={styles.cancel}><Text style={styles.editText}>Cancel</Text></Pressable>
    </View> : null}
  </SafeAreaScrollView>;
}

function AddressField({ label, value, onChangeText, placeholder, maxLength, multiline = false, keyboardType = 'default' }: { label: string; value: string; onChangeText: (value: string) => void; placeholder: string; maxLength: number; multiline?: boolean; keyboardType?: 'default' | 'phone-pad' }) {
  return <View><Text style={pageStyles.label}>{label}</Text><TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={colors.muted} maxLength={maxLength} multiline={multiline} keyboardType={keyboardType} style={[pageStyles.field, multiline && styles.multiline]} /></View>;
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingBottom: 44 },
  back: { color: colors.blushDark, fontSize: 13, fontWeight: '700', paddingVertical: 8, marginBottom: spacing.sm },
  description: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 6 },
  notice: { gap: 10, backgroundColor: colors.surface, borderRadius: radii.md, padding: spacing.lg, marginTop: spacing.lg },
  noticeText: { color: colors.muted, fontSize: 13, lineHeight: 20 },
  error: { color: colors.danger, backgroundColor: colors.dangerSoft, borderRadius: radii.md, padding: 11, fontSize: 12, lineHeight: 18, marginTop: 12 },
  sectionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.xl, marginBottom: spacing.sm },
  sectionTitle: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  addButton: { backgroundColor: colors.blushSoft, borderRadius: radii.pill, paddingHorizontal: 13, paddingVertical: 9 },
  addText: { color: colors.blushDark, fontSize: 12, fontWeight: '700' },
  empty: { alignItems: 'center', backgroundColor: colors.surface, borderRadius: radii.md, padding: spacing.lg, marginTop: spacing.sm },
  emptyTitle: { color: colors.ink, fontWeight: '700', fontSize: 15 },
  addressCard: { backgroundColor: colors.surface, borderRadius: radii.md, padding: spacing.lg, marginTop: spacing.sm },
  addressLabel: { color: colors.blushDark, fontSize: 13, fontWeight: '700' },
  addressName: { color: colors.ink, fontSize: 13, fontWeight: '600', marginTop: 7 },
  actions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 9, marginTop: spacing.md },
  editButton: { paddingHorizontal: 10, paddingVertical: 9 },
  editText: { color: colors.blushDark, fontSize: 11, fontWeight: '700' },
  deleteButton: { paddingHorizontal: 10, paddingVertical: 9 },
  deleteText: { color: colors.danger, fontSize: 11, fontWeight: '700' },
  form: { backgroundColor: colors.surface, borderRadius: radii.md, padding: spacing.lg, marginTop: spacing.xl },
  multiline: { minHeight: 76, textAlignVertical: 'top' },
  cancel: { alignItems: 'center', padding: 12 },
});
