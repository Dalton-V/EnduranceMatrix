import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import Icon from './components/Icon.jsx'
import Studio from './features/studio/Studio.jsx'
import './App.css'

const treePath = '/calisthenics/skill-tree'
const SkillTreePage = lazy(() => import('./features/skillTree/SkillTreePage.jsx'))
const pages = [
  { path: '/', title: 'Training studio', icon: 'studio' },
  { path: '/plans', title: 'Plan library', icon: 'library' },
  { path: '/compare', title: 'Plan insights', icon: 'insights' },
  { path: treePath, title: 'Skill Tree', icon: 'tree' },
]

function Brand() {
  return (
    <a href="/" className="brand" aria-label="Endurance Matrix home">
      <span className="brand-mark" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span>
        Endurance<span className="brand-light">Matrix</span>
      </span>
    </a>
  )
}

function ThemeSwitch() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme)
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    try {
      localStorage.setItem('em.appearance', theme)
    } catch {
      /* Keep the session preference. */
    }
  }, [theme])
  return (
    <div className="theme-switch" role="group" aria-label="Appearance">
      {['light', 'dark'].map((value) => (
        <button aria-pressed={value === theme} key={value} onClick={() => setTheme(value)}>
          <Icon name={value === 'light' ? 'sun' : 'moon'} size={15} />
          {value === 'light' ? 'Light' : 'Dark'}
        </button>
      ))}
    </div>
  )
}

export default function App() {
  const path = window.location.pathname.replace(/\/$/, '') || '/'
  const page = pages.find((item) => item.path === path) || pages[0]
  const [menu, setMenu] = useState(false)
  const [scenarios, setScenarios] = useState(() => new URLSearchParams(location.search).has('scenarios'))
  const menuButton = useRef(null)
  const sidebar = useRef(null)
  useEffect(() => {
    if (!menu) return
    sidebar.current.querySelector('nav a')?.focus()
    function dismiss(event) {
      if (event.key === 'Escape') {
        setMenu(false)
        menuButton.current?.focus()
      }
    }
    document.addEventListener('keydown', dismiss)
    return () => document.removeEventListener('keydown', dismiss)
  }, [menu])
  const tree = path === treePath
  useEffect(() => {
    document.title = page.title + ' · Endurance Matrix'
  }, [page.title])
  function scenarioNav() {
    if (tree) location.assign('/?scenarios=1')
    else {
      setScenarios(true)
      setMenu(false)
    }
  }
  function link(item) {
    return (
      <a key={item.path} href={item.path} aria-current={page === item ? 'page' : undefined}>
        <Icon name={item.icon} />
        {item.title}
      </a>
    )
  }
  return (
    <div className="app-shell">
      <a className="skip" href="#workspace">
        Skip to workspace
      </a>
      <aside ref={sidebar} className={'sidebar' + (menu ? ' mobile-open' : '')}>
        <Brand />
        <nav id="site-navigation" aria-label="Main navigation">
          <p className="nav-label">Workspace</p>
          {pages.slice(0, 3).map(link)}
          <button onClick={scenarioNav}>
            <Icon name="save" />
            Saved scenarios
          </button>
          <p className="nav-label second">Calisthenics</p>
          {link(pages[3])}
        </nav>
        <div className="sidebar-bottom">
          <span className="nav-label">Appearance</span>
          <ThemeSwitch />
        </div>
      </aside>
      {menu && (
        <button
          className="menu-backdrop"
          aria-label="Close navigation"
          onClick={() => {
            setMenu(false)
            menuButton.current?.focus()
          }}
        />
      )}
      <div className="main-column">
        <header className="topbar">
          <div className="crumb">
            <button
              ref={menuButton}
              className="icon-btn mobile-menu"
              aria-expanded={menu}
              aria-label="Toggle navigation"
              aria-controls="site-navigation"
              onClick={() => setMenu(!menu)}
            >
              <Icon name={menu ? 'close' : 'menu'} />
            </button>
            <Icon name="layers" size={16} />
            <span>Workspace</span>
            <Icon name="next" size={12} />
            <strong>{page.title}</strong>
          </div>
          <time className="today-stamp">
            <Icon name="calendar" size={15} />
            {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
          </time>
        </header>
        <div id="workspace" tabIndex={-1}>
          {tree ? (
            <Suspense
              fallback={
                <p className="loading" role="status">
                  Loading the Skill Tree…
                </p>
              }
            >
              <SkillTreePage />
            </Suspense>
          ) : (
            <Studio
              path={path}
              scenarios={scenarios}
              onCloseScenarios={() => setScenarios(false)}
              onOpenScenarios={scenarioNav}
            />
          )}
        </div>
      </div>
    </div>
  )
}
