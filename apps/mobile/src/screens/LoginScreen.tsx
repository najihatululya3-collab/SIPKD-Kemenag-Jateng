import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Banner, Card, LabeledInput, PrimaryButton } from '../components/ui';
import { API_BASE_URL, getApiConfigurationHint, IS_API_CONFIGURED } from '../config/env';
import { useAuth, type MobileRegistrationStatus } from '../context/AuthContext';
import { colors } from '../theme/colors';

type ScreenMode = 'login' | 'register' | 'status';

const UNIT_OPTIONS: Array<{ key: 'madrasah' | 'urais' | 'phu' | 'umum'; label: string }> = [
  { key: 'madrasah', label: 'Pendidikan Madrasah' },
  { key: 'urais', label: 'Urusan Agama Islam' },
  { key: 'phu', label: 'Haji & Umrah' },
  { key: 'umum', label: 'Subbag Umum & BMN' },
];

export function LoginScreen() {
  const { login, registerPegawai, checkRegistrationStatus } = useAuth();
  const [mode, setMode] = useState<ScreenMode>('login');

  // Login state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingInfo, setPendingInfo] = useState<string | null>(null);

  // Registration state
  const [regName, setRegName] = useState('');
  const [regNip, setRegNip] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regUnit, setRegUnit] = useState<'madrasah' | 'urais' | 'phu' | 'umum'>('madrasah');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirm, setRegConfirm] = useState('');
  const [regSuccess, setRegSuccess] = useState<string | null>(null);

  // Status check state
  const [statusId, setStatusId] = useState('');
  const [statusPwd, setStatusPwd] = useState('');
  const [statusResult, setStatusResult] = useState<MobileRegistrationStatus | null>(null);

  const switchMode = (next: ScreenMode) => {
    setError(null);
    setPendingInfo(null);
    setRegSuccess(null);
    setStatusResult(null);
    setMode(next);
  };

  const handleLogin = async () => {
    setError(null);
    setPendingInfo(null);
    if (!identifier.trim() || !password) {
      setError('Masukkan NIP / email / username dan kata sandi terlebih dahulu.');
      return;
    }
    setSubmitting(true);
    const res = await login(identifier, password);
    setSubmitting(false);
    if (!res.ok) {
      if (res.code === 'ACCOUNT_PENDING_VERIFICATION') {
        setPendingInfo(res.error || 'Akun Anda sedang menunggu verifikasi Super Admin.');
      } else {
        setError(res.error || 'Gagal masuk. Periksa kembali kredensial Anda.');
      }
    }
  };

  const handleRegister = async () => {
    setError(null);
    setRegSuccess(null);
    if (regName.trim().length < 3 || regNip.trim().length < 5 || !regEmail.trim() || !regPhone.trim()) {
      setError('Lengkapi seluruh kolom identitas pendaftaran dengan benar.');
      return;
    }
    if (regPassword.length < 6) {
      setError('Kata sandi minimal 6 karakter.');
      return;
    }
    if (regPassword !== regConfirm) {
      setError('Konfirmasi kata sandi tidak cocok.');
      return;
    }
    setSubmitting(true);
    const res = await registerPegawai({
      name: regName.trim(),
      nip: regNip.trim(),
      email: regEmail.trim(),
      phone: regPhone.trim(),
      unitKey: regUnit,
      password: regPassword,
      confirmPassword: regConfirm,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'Pendaftaran gagal dikirim.');
      return;
    }
    setRegSuccess(
      res.message ||
        'Pendaftaran berhasil dikirim dan berstatus Menunggu Verifikasi Super Admin.'
    );
    setRegName('');
    setRegNip('');
    setRegEmail('');
    setRegPhone('');
    setRegPassword('');
    setRegConfirm('');
  };

  const handleCheckStatus = async () => {
    setError(null);
    setStatusResult(null);
    if (!statusId.trim() || !statusPwd) {
      setError('Masukkan NIP / email dan kata sandi yang digunakan saat mendaftar.');
      return;
    }
    setSubmitting(true);
    const res = await checkRegistrationStatus(statusId, statusPwd);
    setSubmitting(false);
    if (!res.ok || !res.status) {
      setError(res.error || 'Status pendaftaran tidak ditemukan.');
      return;
    }
    setStatusResult(res.status);
  };

  const statusLabel = (st: MobileRegistrationStatus['accountStatus']) => {
    if (st === 'aktif') return 'Aktif (Disetujui)';
    if (st === 'menunggu_verifikasi') return 'Menunggu Verifikasi';
    if (st === 'ditolak') return 'Ditolak';
    return 'Nonaktif';
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.hero}>
            <View style={styles.logoCircle}>
              <Ionicons name="car-sport" size={34} color={colors.white} />
            </View>
            <Text style={styles.brand}>SIPKD Mobile</Text>
            <Text style={styles.subtitle}>
              Kementerian Agama Provinsi Jawa Tengah
            </Text>
            <Text style={styles.caption}>
              Khusus akun Pegawai &amp; Petugas Satpam
            </Text>
          </View>

          {!IS_API_CONFIGURED && (
            <Banner
              tone="warning"
              text={`Konfigurasi API belum diisi. ${getApiConfigurationHint()}`}
            />
          )}

          {mode === 'login' && (
            <Card style={styles.formCard}>
              <Text style={styles.formTitle}>Masuk ke Akun Anda</Text>
              <Text style={styles.formSub}>
                Gunakan NIP, email, atau username yang terdaftar di SIPKD.
              </Text>

              <LabeledInput
                label="NIP / Email / Username"
                value={identifier}
                onChangeText={setIdentifier}
                placeholder="Masukkan NIP, email, atau username"
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="username"
                returnKeyType="next"
              />

              <View style={styles.passwordWrap}>
                <LabeledInput
                  label="Kata Sandi"
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Masukkan kata sandi"
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  textContentType="password"
                  returnKeyType="done"
                  onSubmitEditing={handleLogin}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword((prev) => !prev)}
                  style={styles.eyeButton}
                  accessibilityLabel="Tampilkan atau sembunyikan kata sandi"
                >
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color={colors.textMuted}
                  />
                </TouchableOpacity>
              </View>

              {pendingInfo && <Banner tone="warning" text={pendingInfo} />}
              {error && <Banner tone="error" text={error} />}

              <PrimaryButton
                title={submitting ? 'Memeriksa...' : 'Masuk'}
                icon="log-in-outline"
                onPress={handleLogin}
                loading={submitting}
                disabled={!IS_API_CONFIGURED}
              />

              <View style={styles.divider} />

              <TouchableOpacity
                onPress={() => switchMode('register')}
                style={styles.secondaryBtn}
                disabled={!IS_API_CONFIGURED}
              >
                <Ionicons name="person-add-outline" size={18} color={colors.greenDark} />
                <Text style={styles.secondaryBtnText}>Daftar Akun Pegawai</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  setStatusId(identifier.trim());
                  setStatusPwd('');
                  switchMode('status');
                }}
                style={styles.linkBtn}
              >
                <Text style={styles.linkText}>Cek Status Pendaftaran</Text>
              </TouchableOpacity>
            </Card>
          )}

          {mode === 'register' && (
            <Card style={styles.formCard}>
              <Text style={styles.formTitle}>Daftar Akun Pegawai</Text>
              <Text style={styles.formSub}>
                Registrasi umum hanya untuk peran Pegawai dan memerlukan persetujuan Super Admin.
              </Text>

              {regSuccess ? (
                <>
                  <Banner tone="success" text={regSuccess} />
                  <PrimaryButton
                    title="Kembali ke Login"
                    icon="arrow-back-outline"
                    onPress={() => switchMode('login')}
                  />
                </>
              ) : (
                <>
                  <LabeledInput
                    label="Nama Lengkap"
                    value={regName}
                    onChangeText={setRegName}
                    placeholder="Nama sesuai data kepegawaian"
                  />
                  <LabeledInput
                    label="NIP"
                    value={regNip}
                    onChangeText={setRegNip}
                    placeholder="18 digit NIP"
                    autoCapitalize="none"
                  />
                  <LabeledInput
                    label="Email"
                    value={regEmail}
                    onChangeText={setRegEmail}
                    placeholder="nama@kemenag-jateng.go.id"
                    autoCapitalize="none"
                    keyboardType="email-address"
                  />
                  <LabeledInput
                    label="Nomor HP"
                    value={regPhone}
                    onChangeText={setRegPhone}
                    placeholder="08xxxxxxxxxx"
                    keyboardType="phone-pad"
                  />

                  <View style={{ gap: 6 }}>
                    <Text style={styles.unitLabel}>Unit Kerja</Text>
                    <View style={styles.unitGrid}>
                      {UNIT_OPTIONS.map((opt) => {
                        const active = regUnit === opt.key;
                        return (
                          <TouchableOpacity
                            key={opt.key}
                            onPress={() => setRegUnit(opt.key)}
                            style={[styles.unitChip, active && styles.unitChipActive]}
                          >
                            <Text style={[styles.unitChipText, active && styles.unitChipTextActive]}>
                              {opt.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>

                  <LabeledInput
                    label="Kata Sandi (min. 6 karakter)"
                    value={regPassword}
                    onChangeText={setRegPassword}
                    placeholder="Masukkan kata sandi"
                    secureTextEntry
                    autoCapitalize="none"
                  />
                  <LabeledInput
                    label="Konfirmasi Kata Sandi"
                    value={regConfirm}
                    onChangeText={setRegConfirm}
                    placeholder="Ulangi kata sandi"
                    secureTextEntry
                    autoCapitalize="none"
                  />

                  {error && <Banner tone="error" text={error} />}

                  <PrimaryButton
                    title={submitting ? 'Mengirim...' : 'Daftar Sekarang'}
                    icon="checkmark-circle-outline"
                    onPress={handleRegister}
                    loading={submitting}
                    disabled={!IS_API_CONFIGURED}
                  />

                  <TouchableOpacity onPress={() => switchMode('login')} style={styles.linkBtn}>
                    <Text style={styles.linkText}>Sudah punya akun? Kembali ke Login</Text>
                  </TouchableOpacity>
                </>
              )}
            </Card>
          )}

          {mode === 'status' && (
            <Card style={styles.formCard}>
              <Text style={styles.formTitle}>Cek Status Pendaftaran</Text>
              <Text style={styles.formSub}>
                Masukkan NIP atau email beserta kata sandi saat mendaftar.
              </Text>

              <LabeledInput
                label="NIP / Email"
                value={statusId}
                onChangeText={setStatusId}
                placeholder="NIP atau email terdaftar"
                autoCapitalize="none"
              />
              <LabeledInput
                label="Kata Sandi"
                value={statusPwd}
                onChangeText={setStatusPwd}
                placeholder="Kata sandi akun"
                secureTextEntry
                autoCapitalize="none"
              />

              {error && <Banner tone="error" text={error} />}

              {statusResult && (
                <View style={styles.statusBox}>
                  <Text style={styles.statusName}>{statusResult.name}</Text>
                  <Text style={styles.statusLine}>NIP: {statusResult.nip}</Text>
                  <Text style={styles.statusLine}>Unit: {statusResult.unit}</Text>
                  <Text style={styles.statusBadgeText}>
                    Status: {statusLabel(statusResult.accountStatus)}
                  </Text>
                  {statusResult.accountStatus === 'ditolak' && (
                    <Banner
                      tone="error"
                      text={`Alasan penolakan: ${
                        statusResult.rejectionReason || 'Tidak ada catatan tambahan.'
                      }`}
                    />
                  )}
                  {statusResult.accountStatus === 'menunggu_verifikasi' && (
                    <Banner
                      tone="warning"
                      text="Pendaftaran Anda sedang menunggu persetujuan Super Admin."
                    />
                  )}
                </View>
              )}

              <PrimaryButton
                title={submitting ? 'Memeriksa...' : 'Periksa Status'}
                icon="search-outline"
                onPress={handleCheckStatus}
                loading={submitting}
                disabled={!IS_API_CONFIGURED}
              />

              <TouchableOpacity onPress={() => switchMode('login')} style={styles.linkBtn}>
                <Text style={styles.linkText}>Kembali ke Login</Text>
              </TouchableOpacity>
            </Card>
          )}

          <View style={styles.footer}>
            <Ionicons name="shield-checkmark-outline" size={16} color={colors.green} />
            <Text style={styles.footerText}>
              Admin dan Super Admin silakan mengakses melalui Website SIPKD.
            </Text>
          </View>

          {IS_API_CONFIGURED && (
            <Text style={styles.serverInfo} numberOfLines={1}>
              Server: {API_BASE_URL}
            </Text>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
    gap: 16,
  },
  hero: {
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  logoCircle: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
    shadowColor: colors.greenDark,
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  brand: {
    fontSize: 26,
    fontWeight: '800',
    color: colors.greenDark,
  },
  subtitle: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
    textAlign: 'center',
  },
  caption: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
  },
  formCard: {
    gap: 14,
    padding: 20,
  },
  formTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  formSub: {
    fontSize: 13,
    color: colors.textMuted,
    lineHeight: 19,
    marginTop: -6,
  },
  passwordWrap: {
    position: 'relative',
  },
  eyeButton: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    padding: 4,
  },
  divider: {
    height: 1,
    backgroundColor: colors.outlineVariant,
    opacity: 0.5,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.green,
    backgroundColor: colors.greenTint,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.greenDark,
  },
  linkBtn: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  linkText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.green,
  },
  unitLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
  },
  unitGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  unitChip: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.white,
  },
  unitChipActive: {
    borderColor: colors.green,
    backgroundColor: colors.greenTint,
  },
  unitChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
  },
  unitChipTextActive: {
    color: colors.greenDark,
  },
  statusBox: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surface,
    gap: 6,
  },
  statusName: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  statusLine: {
    fontSize: 12,
    color: colors.textMuted,
  },
  statusBadgeText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.greenDark,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  footerText: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
    flexShrink: 1,
  },
  serverInfo: {
    fontSize: 11,
    color: colors.outline,
    textAlign: 'center',
  },
});
