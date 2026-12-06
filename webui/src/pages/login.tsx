import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, FieldError, InputGroup, Label, Spinner, Tabs, TextField } from '@heroui/react'
import {
  Eye,
  EyeOff,
  Hash,
  KeyRound,
  LockKeyhole,
  LogIn,
  Moon,
  ShieldCheck,
  SunMedium,
  TriangleAlert,
  UserRound,
} from 'lucide-react'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { useTheme } from '../lib/theme'
import { extractMessage, notify } from '../lib/notify'
import { cn } from '../lib/utils'

type LoginMode = 'password' | 'token'

function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id="wc-login-brand" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#06b6d4" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill="url(#wc-login-brand)" />
      <path
        d="M20 18c0 8-2 12-6 16 4 1 6 4 6 8v4h8v-9c0-3 1-5 4-5s4 2 4 5v9h8v-4c0-4 2-7 6-8-4-4-6-8-6-16H20z"
        fill="#fff"
        opacity=".96"
      />
      <circle cx="24" cy="27" r="2" fill="#1e1b4b" />
      <circle cx="40" cy="27" r="2" fill="#1e1b4b" />
    </svg>
  )
}

export default function LoginPage() {
  const { t, locale, setLocale } = useI18n()
  const { resolved, setMode } = useTheme()
  const { user, booting, loginPassword, loginToken } = useAuth()
  const navigate = useNavigate()

  const [mode, setLoginMode] = useState<LoginMode>('password')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [tokenId, setTokenId] = useState('')
  const [token, setToken] = useState('')
  const [pending, setPending] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const zh = locale === 'zh-CN'
  const busy = booting || !!user

  useEffect(() => {
    if (user) navigate('/', { replace: true })
  }, [user, navigate])

  const nameError = attempted && mode === 'password' && !name.trim() ? (zh ? '请输入用户名' : 'Enter your username') : null
  const passwordError = attempted && mode === 'password' && !password ? (zh ? '请输入密码' : 'Enter your password') : null
  const tokenIdError =
    attempted && mode === 'token' && !/^\d+$/.test(tokenId.trim())
      ? zh
        ? '请输入纯数字的用户 ID'
        : 'User ID must be a number'
      : null
  const tokenError = attempted && mode === 'token' && !token.trim() ? (zh ? '请输入令牌' : 'Enter your token') : null

  function selectMode(key: string) {
    if (key !== 'password' && key !== 'token') return
    setLoginMode(key)
    setFormError(null)
    setAttempted(false)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setFormError(null)
    setAttempted(true)

    if (mode === 'password') {
      if (!name.trim() || !password) return
    } else if (!/^\d+$/.test(tokenId.trim()) || !token.trim()) {
      return
    }

    setPending(true)
    try {
      if (mode === 'password') {
        await loginPassword(name.trim(), password)
      } else {
        await loginToken(Number(tokenId.trim()), token.trim())
      }
      // AuthProvider persists the returned token; the effect above redirects once the user lands.
    } catch (error) {
      setFormError(extractMessage(error))
      notify.error(t('login.failed'), error)
    } finally {
      setPending(false)
    }
  }

  function toggleTheme() {
    setMode(resolved === 'dark' ? 'light' : 'dark')
  }

  function toggleLocale() {
    setLocale(zh ? 'en-US' : 'zh-CN')
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-background">
      {/* Brand glow backdrop */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-[540px] w-[760px] -translate-x-1/2 rounded-full bg-linear-to-br from-violet-500/25 via-fuchsia-500/10 to-cyan-400/25 blur-3xl" />
        <div className="absolute -bottom-48 -right-24 h-[420px] w-[420px] rounded-full bg-linear-to-tr from-cyan-400/15 via-sky-500/10 to-transparent blur-3xl" />
        <div className="absolute -bottom-40 -left-28 h-[380px] w-[380px] rounded-full bg-linear-to-tr from-violet-500/15 via-indigo-500/10 to-transparent blur-3xl" />
      </div>

      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 py-10 sm:py-14">
        <div className="w-full max-w-[420px]">
          <div className="wc-rise relative overflow-hidden rounded-2xl border border-border bg-surface/85 p-6 shadow-2xl shadow-black/10 backdrop-blur-xl sm:p-8">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-accent/50 to-transparent"
            />

            <div className="flex flex-col items-center text-center">
              <span className="relative mb-4 flex size-14 items-center justify-center">
                <span aria-hidden className="absolute inset-0 rounded-2xl bg-linear-to-br from-violet-500/35 to-cyan-400/35 blur-lg" />
                <BrandMark className="relative size-14 drop-shadow-sm" />
              </span>
              <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">{t('login.title')}</h1>
              <p className="mt-1.5 max-w-[320px] text-sm text-muted">{t('login.subtitle')}</p>
            </div>

            <Tabs
              className="mt-6 w-full"
              selectedKey={mode}
              isDisabled={pending}
              onSelectionChange={(key) => selectMode(String(key))}
              aria-label={t('login.title')}
            >
              <Tabs.ListContainer className="w-full">
                <Tabs.List aria-label={t('login.title')} className="w-full">
                  <Tabs.Tab id="password" className="flex-1 justify-center">
                    <LockKeyhole size={15} className="me-1.5 shrink-0" />
                    {t('login.passwordLogin')}
                    <Tabs.Indicator />
                  </Tabs.Tab>
                  <Tabs.Tab id="token" className="flex-1 justify-center">
                    <KeyRound size={15} className="me-1.5 shrink-0" />
                    {t('login.tokenLogin')}
                    <Tabs.Indicator />
                  </Tabs.Tab>
                </Tabs.List>
              </Tabs.ListContainer>

              <Tabs.Panel id="password" className="pt-5">
                <form className="space-y-4" noValidate onSubmit={handleSubmit}>
                  <TextField
                    fullWidth
                    isRequired
                    isInvalid={!!nameError}
                    name="username"
                    value={name}
                    onChange={(value) => {
                      setName(value)
                      setFormError(null)
                    }}
                    className="w-full"
                    variant="secondary"
                  >
                    <Label className="text-xs font-medium text-foreground">{t('login.username')}</Label>
                    <InputGroup fullWidth variant="secondary">
                      <InputGroup.Prefix>
                        <UserRound className="size-4 text-muted" />
                      </InputGroup.Prefix>
                      <InputGroup.Input
                        className="w-full"
                        autoFocus
                        autoComplete="username"
                        placeholder={zh ? '输入用户名' : 'Enter your username'}
                      />
                    </InputGroup>
                    {nameError ? <FieldError>{nameError}</FieldError> : null}
                  </TextField>

                  <TextField
                    fullWidth
                    isRequired
                    isInvalid={!!passwordError}
                    name="password"
                    value={password}
                    onChange={(value) => {
                      setPassword(value)
                      setFormError(null)
                    }}
                    className="w-full"
                    variant="secondary"
                  >
                    <Label className="text-xs font-medium text-foreground">{t('login.password')}</Label>
                    <InputGroup fullWidth variant="secondary">
                      <InputGroup.Prefix>
                        <LockKeyhole className="size-4 text-muted" />
                      </InputGroup.Prefix>
                      <InputGroup.Input
                        className="w-full"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        placeholder={zh ? '输入密码' : 'Enter your password'}
                      />
                      <InputGroup.Suffix className="pe-1">
                        <Button
                          isIconOnly
                          size="sm"
                          type="button"
                          variant="ghost"
                          className="size-7 rounded-lg"
                          aria-label={showPassword ? (zh ? '隐藏密码' : 'Hide password') : zh ? '显示密码' : 'Show password'}
                          onPress={() => setShowPassword((value) => !value)}
                        >
                          {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                        </Button>
                      </InputGroup.Suffix>
                    </InputGroup>
                    {passwordError ? <FieldError>{passwordError}</FieldError> : null}
                  </TextField>

                  {formError ? <FormError message={formError} /> : null}

                  <Button
                    fullWidth
                    type="submit"
                    isPending={pending}
                    isDisabled={pending}
                    className="mt-1 h-10"
                    variant="primary"
                  >
                    {({ isPending }) => (
                      <>
                        {isPending ? <Spinner color="current" size="sm" /> : <LogIn size={16} />}
                        {isPending ? t('login.submitting') : t('login.submit')}
                      </>
                    )}
                  </Button>
                </form>
              </Tabs.Panel>

              <Tabs.Panel id="token" className="pt-5">
                <form className="space-y-4" noValidate onSubmit={handleSubmit}>
                  <TextField
                    fullWidth
                    isRequired
                    isInvalid={!!tokenIdError}
                    name="userId"
                    value={tokenId}
                    onChange={(value) => {
                      setTokenId(value.replace(/[^\d]/g, ''))
                      setFormError(null)
                    }}
                    className="w-full"
                    variant="secondary"
                  >
                    <Label className="text-xs font-medium text-foreground">{t('login.tokenId')}</Label>
                    <InputGroup fullWidth variant="secondary">
                      <InputGroup.Prefix>
                        <Hash className="size-4 text-muted" />
                      </InputGroup.Prefix>
                      <InputGroup.Input
                        className="w-full"
                        autoFocus
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder={zh ? '例如 1' : 'e.g. 1'}
                      />
                    </InputGroup>
                    {tokenIdError ? <FieldError>{tokenIdError}</FieldError> : null}
                  </TextField>

                  <TextField
                    fullWidth
                    isRequired
                    isInvalid={!!tokenError}
                    name="token"
                    value={token}
                    onChange={(value) => {
                      setToken(value)
                      setFormError(null)
                    }}
                    className="w-full"
                    variant="secondary"
                  >
                    <Label className="text-xs font-medium text-foreground">{t('login.token')}</Label>
                    <InputGroup fullWidth variant="secondary">
                      <InputGroup.Prefix>
                        <KeyRound className="size-4 text-muted" />
                      </InputGroup.Prefix>
                      <InputGroup.Input
                        className="wc-mono w-full"
                        type="text"
                        spellCheck={false}
                        autoComplete="off"
                        placeholder={zh ? '粘贴控制台令牌' : 'Paste your console token'}
                      />
                    </InputGroup>
                    {tokenError ? <FieldError>{tokenError}</FieldError> : null}
                  </TextField>

                  {formError ? <FormError message={formError} /> : null}

                  <Button
                    fullWidth
                    type="submit"
                    isPending={pending}
                    isDisabled={pending}
                    className="mt-1 h-10"
                    variant="primary"
                  >
                    {({ isPending }) => (
                      <>
                        {isPending ? <Spinner color="current" size="sm" /> : <LogIn size={16} />}
                        {isPending ? t('login.submitting') : t('login.submit')}
                      </>
                    )}
                  </Button>
                </form>
              </Tabs.Panel>
            </Tabs>

            {busy ? (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 rounded-2xl bg-background/70 backdrop-blur-md">
                <Spinner size="lg" />
                <span className="px-6 text-center text-sm text-muted">
                  {user ? t('login.welcomeBack', { name: user.name || t('auth.user') }) : t('common.loading')}
                </span>
              </div>
            ) : null}
          </div>

          <div className="mt-5 flex items-start justify-center gap-1.5 px-2 text-center text-[11px] leading-relaxed text-muted/80">
            <ShieldCheck size={13} className="mt-0.5 shrink-0" />
            <span>{t('login.platformHint')}</span>
          </div>
        </div>
      </div>

      <div className="relative z-10 pb-6 text-center text-[11px] text-muted/60">WhiteCat Console · React + HeroUI</div>

      <div className="fixed bottom-4 right-4 z-20 flex items-center gap-1 rounded-full border border-border bg-surface/80 p-1 shadow-lg shadow-black/5 backdrop-blur-xl">
        <Button
          size="sm"
          variant="ghost"
          className="h-7 min-w-8 rounded-full px-2 text-[11px] font-semibold"
          aria-label={zh ? 'Switch to English' : '切换到简体中文'}
          onPress={toggleLocale}
        >
          {zh ? 'EN' : '中'}
        </Button>
        <Button
          isIconOnly
          size="sm"
          variant="ghost"
          className="size-7 rounded-full"
          aria-label={resolved === 'dark' ? (zh ? '切换到浅色模式' : 'Switch to light mode') : zh ? '切换到深色模式' : 'Switch to dark mode'}
          onPress={toggleTheme}
        >
          {resolved === 'dark' ? <SunMedium size={15} /> : <Moon size={15} />}
        </Button>
      </div>
    </div>
  )
}

function FormError({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className={cn(
        'flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft/60 px-3 py-2.5',
        'text-xs leading-relaxed text-danger-soft-foreground',
      )}
    >
      <TriangleAlert size={14} className="mt-0.5 shrink-0" />
      <span className="min-w-0 break-words">{message}</span>
    </div>
  )
}
