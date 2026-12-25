import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, BadgeCheck, Check, KeyRound, LogOut, MailWarning, Save } from 'lucide-react'
import { ENTITY_COLORS } from '@/core/domain/entity-appearance'
import { writeAvatarColor } from '@/core/lib/avatar-color'
import { cn } from '@/core/lib/cn'
import { LOCALES, LOCALE_LABEL } from '@/core/i18n/locales'
import { formatDateTime } from '@/core/lib/format'
import { Button } from '@/shared/ui/button'
import { UserAvatar } from '@/shared/ui/avatar'
import { useAvatarColor } from '@/shared/ui/avatar-color'
import { entityTone } from '@/shared/ui/entity-tone'
import { Segmented } from '@/shared/ui/segmented'
import { TextField } from '@/shared/ui/text-field'
import { useAuthStore } from '@/features/auth'
import {
  passwordChangeSchema,
  profileSchema,
  type PasswordChangeValues,
  type ProfileValues,
} from '@/features/auth/application/schemas'
import { AuthErrorNote, AuthSuccessNote } from '@/features/auth/presentation/auth-error-note'
import { McpSection } from '@/features/mcp'
import { useI18n, useT } from '@/app/providers/i18n-provider'
import { useTheme } from '@/app/providers/theme-provider'

function Section({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: React.ReactNode
}) {
  return (
    <section className="rounded-lg border border-border bg-card p-5">
      <h2 className="text-sm font-semibold">{title}</h2>
      <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
      <div className="mt-4">{children}</div>
    </section>
  )
}

function IdentityCard() {
  const t = useT()
  const user = useAuthStore((state) => state.user)
  const pending = useAuthStore((state) => state.pending)
  const sendEmailVerification = useAuthStore((state) => state.sendEmailVerification)
  const [notice, setNotice] = useState<string | null>(null)
  const color = useAvatarColor(user?.id ?? '')

  if (!user) return null

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className={cn('h-16', entityTone(color).header)} />
      <div className="-mt-9 flex flex-col items-center px-5 pb-5">
        <UserAvatar
          userId={user.id}
          name={user.displayName}
          email={user.email}
          photoUrl={user.photoUrl}
          size="xl"
          className="ring-4 ring-card"
        />
        <p className="mt-3 max-w-full truncate text-base font-semibold">
          {user.displayName || t('profile.noName')}
        </p>
        <p className="max-w-full truncate text-xs text-muted-foreground">{user.email}</p>

        {user.emailVerified ? (
          <span className="mt-3 inline-flex items-center gap-1 text-[11px] text-status-success">
            <BadgeCheck className="size-3" />
            {t('profile.emailVerified')}
          </span>
        ) : (
          <div className="mt-4 w-full rounded-lg bg-status-redirect/10 p-3">
            <p className="flex items-center gap-1.5 text-xs font-medium text-status-redirect">
              <MailWarning className="size-3.5" />
              {t('profile.emailNotVerified')}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">{t('profile.verifyHint')}</p>
            <AuthSuccessNote message={notice} />
            <Button
              className="mt-2"
              variant="outline"
              size="sm"
              loading={pending}
              onClick={async () => {
                if (await sendEmailVerification()) setNotice(t('profile.verificationSent'))
              }}
            >
              {t('profile.sendVerification')}
            </Button>
          </div>
        )}

        <dl className="mt-4 grid w-full gap-2 text-xs">
          <div className="flex min-w-0 justify-between gap-3">
            <dt className="shrink-0 whitespace-nowrap text-muted-foreground">{t('profile.userId')}</dt>
            <dd className="min-w-0 truncate font-mono text-[11px]">{user.id}</dd>
          </div>
          <div className="flex min-w-0 justify-between gap-3">
            <dt className="shrink-0 whitespace-nowrap text-muted-foreground">{t('profile.createdAt')}</dt>
            <dd className="whitespace-nowrap">{formatDateTime(user.createdAt)}</dd>
          </div>
          <div className="flex min-w-0 justify-between gap-3">
            <dt className="shrink-0 whitespace-nowrap text-muted-foreground">{t('profile.lastSignIn')}</dt>
            <dd className="whitespace-nowrap">{formatDateTime(user.lastSignInAt)}</dd>
          </div>
        </dl>
      </div>
    </section>
  )
}

function AvatarColorPicker() {
  const t = useT()
  const user = useAuthStore((state) => state.user)
  const current = useAvatarColor(user?.id ?? '')
  if (!user) return null

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs text-muted-foreground">{t('profile.avatarColor')}</span>
      <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label={t('profile.avatarColor')}>
        {ENTITY_COLORS.map((color) => {
          const active = current === color
          return (
            <button
              key={color}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={t(`entity.colors.${color}` as never)}
              onClick={() => writeAvatarColor(user.id, color)}
              className={cn(
                'flex size-6 items-center justify-center rounded-full text-card transition',
                entityTone(color).solid,
                active && 'ring-2 ring-offset-2 ring-offset-card ' + entityTone(color).ring,
              )}
            >
              {active && <Check className="size-3" strokeWidth={3} />}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function PreferencesForm() {
  const { t, locale, setLocale } = useI18n()
  const { theme, setTheme } = useTheme()

  return (
    <Section title={t('profile.preferences')} description={t('profile.preferencesHint')}>
      <div className="flex flex-wrap gap-8">
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium">{t('lang.label')}</span>
          <Segmented
            label={t('lang.label')}
            value={locale}
            onChange={setLocale}
            options={LOCALES.map((item) => ({ value: item, label: LOCALE_LABEL[item] }))}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium">{t('profile.theme')}</span>
          <Segmented
            label={t('profile.theme')}
            value={theme}
            onChange={setTheme}
            options={[
              { value: 'system', label: t('profile.themeSystem') },
              { value: 'light', label: t('profile.themeLight') },
              { value: 'dark', label: t('profile.themeDark') },
            ]}
          />
        </div>
      </div>
    </Section>
  )
}

function passwordStrength(value: string): number {
  if (!value) return 0
  let score = 0
  if (value.length >= 8) score += 1
  if (value.length >= 12) score += 1
  if (/[a-z]/i.test(value) && /\d/.test(value)) score += 1
  if (/[^a-z0-9]/i.test(value) && /[A-Z]/.test(value)) score += 1
  return score
}

function ProfileForm() {
  const t = useT()
  const user = useAuthStore((state) => state.user)
  const pending = useAuthStore((state) => state.pending)
  const error = useAuthStore((state) => state.error)
  const updateProfile = useAuthStore((state) => state.updateProfile)
  const [notice, setNotice] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    values: {
      displayName: user?.displayName ?? '',
      photoUrl: user?.photoUrl ?? '',
    },
  })

  const onSubmit = handleSubmit(async (values) => {
    setNotice(null)
    if (await updateProfile({ displayName: values.displayName, photoUrl: values.photoUrl })) {
      setNotice(t('profile.updated'))
      reset(values)
    }
  })

  return (
    <Section title={t('profile.info')} description={t('profile.infoHint')}>
      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        <AvatarColorPicker />
        <TextField
          label={t('auth.fullName')}
          autoComplete="name"
          error={t(errors.displayName?.message as never)}
          {...register('displayName')}
        />
        <TextField
          label={t('profile.avatarUrl')}
          placeholder="https://…"
          hint={t('profile.avatarHint')}
          error={t(errors.photoUrl?.message as never)}
          {...register('photoUrl')}
        />

        {error?.kind === 'validation' && <AuthErrorNote error={error} />}
        <AuthSuccessNote message={notice} />

        <div>
          <Button type="submit" size="sm" loading={pending} disabled={!isDirty}>
            <Save className="size-3.5" />
            {t('common.save')}
          </Button>
        </div>
      </form>
    </Section>
  )
}

function StrengthMeter({ score }: { score: number }) {
  const t = useT()
  const labels = ['', 'profile.strengthWeak', 'profile.strengthFair', 'profile.strengthGood', 'profile.strengthStrong']
  const tones = ['', 'bg-status-error', 'bg-status-redirect', 'bg-status-success', 'bg-status-success']
  if (score === 0) return null

  return (
    <div className="flex items-center gap-3">
      <div className="flex flex-1 gap-1.5">
        {[1, 2, 3, 4].map((step) => (
          <span
            key={step}
            className={cn('h-1 flex-1 rounded-full', step <= score ? tones[score] : 'bg-muted')}
          />
        ))}
      </div>
      <span className="text-[11px] text-muted-foreground">{t(labels[score] as never)}</span>
    </div>
  )
}

function PasswordForm() {
  const t = useT()
  const pending = useAuthStore((state) => state.pending)
  const error = useAuthStore((state) => state.error)
  const changePassword = useAuthStore((state) => state.changePassword)
  const [notice, setNotice] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<PasswordChangeValues>({
    resolver: zodResolver(passwordChangeSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  })

  const onSubmit = handleSubmit(async (values) => {
    setNotice(null)
    if (await changePassword(values.currentPassword, values.newPassword)) {
      setNotice(t('profile.passwordChanged'))
      reset()
    }
  })

  return (
    <Section title={t('profile.password')} description={t('profile.passwordHint')}>
      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        <TextField
          label={t('profile.currentPassword')}
          type="password"
          autoComplete="current-password"
          error={t(errors.currentPassword?.message as never)}
          {...register('currentPassword')}
        />
        <TextField
          label={t('profile.newPassword')}
          type="password"
          autoComplete="new-password"
          hint={t('auth.passwordHint')}
          error={t(errors.newPassword?.message as never)}
          {...register('newPassword')}
        />
        <TextField
          label={t('profile.confirmNewPassword')}
          type="password"
          autoComplete="new-password"
          error={t(errors.confirmPassword?.message as never)}
          {...register('confirmPassword')}
        />
        <StrengthMeter score={passwordStrength(watch('newPassword') ?? '')} />

        <AuthErrorNote error={error} />
        <AuthSuccessNote message={notice} />

        <div>
          <Button type="submit" size="sm" loading={pending}>
            <KeyRound className="size-3.5" />
            {t('profile.changePassword')}
          </Button>
        </div>
      </form>
    </Section>
  )
}

type ProfileTab = 'profile' | 'security' | 'preferences' | 'mcp'

export function ProfilePage() {
  const t = useT()
  const signOut = useAuthStore((state) => state.signOut)
  const clearError = useAuthStore((state) => state.clearError)
  const [tab, setTab] = useState<ProfileTab>('profile')

  useEffect(() => {
    clearError()
  }, [clearError])

  const tabs: { key: ProfileTab; label: string }[] = [
    { key: 'profile', label: t('profile.tabProfile') },
    { key: 'security', label: t('profile.tabSecurity') },
    { key: 'preferences', label: t('profile.tabPreferences') },
    { key: 'mcp', label: t('profile.tabMcp') },
  ]

  return (
    <div className="h-full overflow-auto [scrollbar-gutter:stable]">
      <div className="mx-auto flex max-w-5xl flex-col gap-5 px-6 py-6">
        <Link
          to="/workspaces"
          className="inline-flex w-fit items-center gap-1.5 text-xs text-muted-foreground transition hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          {t('profile.backToWorkbench')}
        </Link>

        <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-3">
            <IdentityCard />
            <Button
              className="w-fit"
              variant="ghost"
              size="sm"
              onClick={() => void signOut()}
            >
              <LogOut className="size-3.5" />
              {t('auth.signOut')}
            </Button>
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            <nav className="flex gap-6 border-b border-border">
              {tabs.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  className={cn(
                    '-mb-px border-b-2 pb-2.5 text-xs transition',
                    tab === item.key
                      ? 'border-primary font-semibold text-foreground'
                      : 'border-transparent text-muted-foreground hover:text-foreground',
                  )}
                >
                  {item.label}
                </button>
              ))}
            </nav>

            {tab === 'profile' && <ProfileForm />}
            {tab === 'security' && <PasswordForm />}
            {tab === 'preferences' && <PreferencesForm />}
            {tab === 'mcp' && <McpSection />}
          </div>
        </div>
      </div>
    </div>
  )
}
