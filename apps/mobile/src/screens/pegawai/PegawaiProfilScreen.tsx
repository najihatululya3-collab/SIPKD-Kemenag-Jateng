import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Banner, Card, LabeledInput, PrimaryButton } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { ApiError, apiRequest } from '../../services/api';
import { colors } from '../../theme/colors';
import type { EmployeeProfile } from '../../types';

export function PegawaiProfilScreen({
  profile,
  onProfileUpdated,
}: {
  profile: EmployeeProfile | null;
  onProfileUpdated: () => Promise<void>;
}) {
  const { user, logout } = useAuth();
  const [phone, setPhone] = useState(profile?.phone || '');
  const [savingPhone, setSavingPhone] = useState(false);
  const [phoneMsg, setPhoneMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPw, setSavingPw] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const handleSavePhone = async () => {
    setPhoneMsg(null);
    if (!phone.trim()) {
      setPhoneMsg({ tone: 'error', text: 'Nomor HP / WhatsApp tidak boleh kosong.' });
      return;
    }
    setSavingPhone(true);
    try {
      await apiRequest('/api/pegawai/profile', {
        method: 'PUT',
        body: JSON.stringify({ phone: phone.trim() }),
      });
      setPhoneMsg({ tone: 'success', text: 'Nomor HP berhasil diperbarui.' });
      await onProfileUpdated();
    } catch (err) {
      setPhoneMsg({
        tone: 'error',
        text: err instanceof ApiError ? err.message : 'Gagal memperbarui nomor HP.',
      });
    } finally {
      setSavingPhone(false);
    }
  };

  const handleChangePassword = async () => {
    setPwMsg(null);
    if (!currentPassword || !newPassword) {
      setPwMsg({ tone: 'error', text: 'Isi kata sandi saat ini dan kata sandi baru.' });
      return;
    }
    if (newPassword.length < 6) {
      setPwMsg({ tone: 'error', text: 'Kata sandi baru minimal 6 karakter.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwMsg({ tone: 'error', text: 'Konfirmasi kata sandi baru tidak cocok.' });
      return;
    }
    setSavingPw(true);
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwMsg({ tone: 'success', text: 'Kata sandi berhasil diperbarui.' });
    } catch (err) {
      setPwMsg({
        tone: 'error',
        text: err instanceof ApiError ? err.message : 'Gagal mengganti kata sandi.',
      });
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Card style={styles.card}>
        <View style={styles.headerRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{user?.initials || 'PG'}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{profile?.name || user?.name}</Text>
            <Text style={styles.role}>Pegawai · {profile?.unit || user?.unit}</Text>
          </View>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>NIP</Text>
          <Text style={styles.infoVal}>{profile?.nip || user?.nip}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Username</Text>
          <Text style={styles.infoVal}>{profile?.username || user?.username}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Email</Text>
          <Text style={styles.infoVal}>{profile?.email || '-'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Jabatan</Text>
          <Text style={styles.infoVal}>{profile?.jabatan || '-'}</Text>
        </View>
      </Card>

      <Card style={styles.card}>
        <Text style={styles.sectionTitle}>Nomor HP / WhatsApp</Text>
        <LabeledInput
          label="Nomor Aktif"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          placeholder="Contoh: 081234567890"
        />
        {phoneMsg && <Banner tone={phoneMsg.tone} text={phoneMsg.text} />}
        <PrimaryButton
          title="Simpan Nomor HP"
          icon="save-outline"
          loading={savingPhone}
          onPress={handleSavePhone}
        />
      </Card>

      <Card style={styles.card}>
        <Text style={styles.sectionTitle}>Ganti Kata Sandi</Text>
        <LabeledInput
          label="Kata Sandi Saat Ini"
          value={currentPassword}
          onChangeText={setCurrentPassword}
          secureTextEntry
          autoCapitalize="none"
        />
        <LabeledInput
          label="Kata Sandi Baru"
          value={newPassword}
          onChangeText={setNewPassword}
          secureTextEntry
          autoCapitalize="none"
          placeholder="Minimal 6 karakter"
        />
        <LabeledInput
          label="Konfirmasi Kata Sandi Baru"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
          autoCapitalize="none"
        />
        {pwMsg && <Banner tone={pwMsg.tone} text={pwMsg.text} />}
        <PrimaryButton
          title="Perbarui Kata Sandi"
          icon="key-outline"
          loading={savingPw}
          variant="secondary"
          onPress={handleChangePassword}
        />
      </Card>

      <PrimaryButton
        title="Keluar dari Aplikasi"
        icon="log-out-outline"
        variant="danger"
        onPress={() => void logout()}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    gap: 14,
    paddingBottom: 32,
  },
  card: {
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 4,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: colors.white,
    fontSize: 18,
    fontWeight: '800',
  },
  name: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.text,
  },
  role: {
    fontSize: 12,
    color: colors.textMuted,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceLow,
  },
  infoLabel: {
    fontSize: 13,
    color: colors.textMuted,
  },
  infoVal: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
    flexShrink: 1,
    textAlign: 'right',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
});
