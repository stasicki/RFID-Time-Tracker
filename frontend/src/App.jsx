import { ThemeProvider } from './contexts/ThemeContext'
import { LanguageProvider } from './contexts/LanguageContext'
import { ConfirmDialogProvider } from './contexts/ConfirmDialogContext'
import AppShell from './components/AppShell'

function App() {
    return (
        <ThemeProvider>
            <LanguageProvider>
                <ConfirmDialogProvider>
                    <AppShell />
                </ConfirmDialogProvider>
            </LanguageProvider>
        </ThemeProvider>
    )
}

export default App
