import { lazy, Suspense } from 'react'
import { MotionConfig } from 'motion/react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { PublicLayout } from '@/components/public/public-layout'
import { LoadingState } from '@/components/ui/primitives'
import LandingPage from '@/pages/landing-page'

const AccountPreview = lazy(() => import('@/pages/account-preview'))
const InformationPage = lazy(() => import('@/pages/information-page'))
const DesignPreview = import.meta.env.DEV ? lazy(() => import('@/pages/design-preview')) : null

function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <Suspense fallback={<LoadingState />}>
          <Routes>
            <Route element={<PublicLayout />}>
              <Route index element={<LandingPage />} />
              {DesignPreview && <Route path="design-system" element={<DesignPreview />} />}
              <Route path="login" element={<AccountPreview mode="login" />} />
              <Route path="signup" element={<AccountPreview mode="signup" />} />
              <Route path="privacy" element={<InformationPage topic="privacy" />} />
              <Route path="terms" element={<InformationPage topic="terms" />} />
              <Route path="cancellations" element={<InformationPage topic="cancellations" />} />
              <Route path="*" element={<AccountPreview mode="missing" />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </MotionConfig>
  )
}

export default App
