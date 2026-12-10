import { lazy, Suspense } from 'react'
import { MotionConfig } from 'motion/react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { PublicLayout } from '@/components/public/public-layout'
import { LoadingState } from '@/components/ui/primitives'
import LandingPage from '@/pages/landing-page'

const AccountPreview = lazy(
  () => import('@/pages/account-preview'),
)

const PassengerDashboard = lazy(
  () => import('@/pages/passenger-dashboard'),
)

const InformationPage = lazy(
  () => import('@/pages/information-page'),
)

const DesignPreview = import.meta.env.DEV
  ? lazy(() => import('@/pages/design-preview'))
  : null

function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <Suspense fallback={<LoadingState />}>
          <Routes>
                        <Route
              path="dashboard"
              element={<PassengerDashboard />}
            />
            <Route element={<PublicLayout />}>
              <Route index element={<LandingPage />} />

              {DesignPreview && (
                <Route path="design-system" element={<DesignPreview />} />
              )}

              <Route
                path="login"
                element={<AccountPreview key="login" mode="login" />}
              />

              <Route
                path="signup"
                element={<AccountPreview key="signup" mode="signup" />}
              />

              <Route
                path="verify-email"
                element={<AccountPreview key="verify" mode="verify" />}
              />

              <Route
                path="resend-verification"
                element={<AccountPreview key="resend" mode="resend" />}
              />

              <Route
                path="forgot-password"
                element={<AccountPreview key="forgot" mode="forgot" />}
              />

              <Route
                path="reset-password"
                element={<AccountPreview key="reset" mode="reset" />}
              />



              <Route path="privacy" element={<InformationPage topic="privacy" />} />
              <Route path="terms" element={<InformationPage topic="terms" />} />
              <Route path="cancellations" element={<InformationPage topic="cancellations" />} />

              <Route
                path="*"
                element={<AccountPreview key="missing" mode="missing" />}
              />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </MotionConfig>
  )
}

export default App