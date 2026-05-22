# EduCore Frontend - Complete Files Index

## Configuration Files (10 files)

### Build & Tool Configuration
- **package.json** - NPM dependencies and scripts
- **vite.config.ts** - Vite build configuration with React plugin
- **tsconfig.json** - Strict TypeScript configuration
- **tsconfig.node.json** - TypeScript for build files
- **tailwind.config.js** - Tailwind CSS with custom color palette
- **postcss.config.js** - PostCSS with Tailwind & Autoprefixer

### Project Files
- **index.html** - HTML entry point with PWA meta tags
- **.gitignore** - Git ignore patterns
- **.env.example** - Environment variables template
- **SETUP.md** - Comprehensive setup guide

## Public Assets (1 file)

- **public/manifest.json** - PWA manifest configuration

## Source Code (23 files, 1066 lines)

### Core Application (3 files)
- **src/main.tsx** - React entry point with StrictMode
- **src/App.tsx** - Main app with routing for 30+ routes
- **src/index.css** - Global styles and Tailwind directives

### Type Definitions (1 file)
- **src/types/index.ts** - 65+ TypeScript interfaces and enums

### Utilities & Libraries (2 files)
- **src/lib/utils.ts** - 15+ utility functions
  - cn() - class merging
  - formatDate(), formatDateTime() - date formatting
  - formatCurrency() - currency formatting
  - getInitials() - name abbreviation
  - capitalize(), enumToString() - string utilities
  - truncate(), isValidEmail() - validation
  - calculatePercentage(), debounce() - misc utilities

- **src/lib/api.ts** - Axios API client
  - apiClient with auth interceptors
  - authApi (login, logout, refresh, me)
  - studentsApi (CRUD operations)
  - teachersApi (CRUD operations)
  - classesApi (CRUD operations)
  - attendanceApi (CRUD operations)
  - gradesApi (CRUD operations)
  - financeApi (fees, payments, receipts)
  - eventsApi (CRUD operations)
  - announcementsApi (CRUD operations)
  - admissionsApi (CRUD operations)
  - riskApi (risk management)
  - reportsApi (reports)
  - usersApi (user management)

### Context & State Management (3 files)
- **src/contexts/AuthContext.tsx** - Authentication context
  - Login/logout functionality
  - Token management
  - Auto-refresh logic
  - User state management

- **src/stores/uiStore.ts** - UI state with Zustand
  - Sidebar toggle state
  - Theme management
  - Notification system

- **src/hooks/useAuth.ts** - useAuth hook
  - Access auth context

### Common Components (13 files)

#### Form & Input Components
- **src/components/common/Input.tsx** - Text input with validation
- **src/components/common/Select.tsx** - Dropdown select
- **src/components/common/Textarea.tsx** - Multi-line text area

#### Container Components
- **src/components/common/Card.tsx** - Card with header/body/footer
- **src/components/common/Modal.tsx** - Dialog/modal component
- **src/components/common/Table.tsx** - Data table with sorting

#### Display Components
- **src/components/common/Button.tsx** - Button with variants
- **src/components/common/Badge.tsx** - Status badges
- **src/components/common/Alert.tsx** - Alert notifications
- **src/components/common/LoadingSpinner.tsx** - Loading indicator
- **src/components/common/EmptyState.tsx** - Empty state UI

### Layout Components (3 files)
- **src/components/layout/Sidebar.tsx** - Navigation sidebar
  - Role-based menu items
  - Collapsible on mobile
  - Logout button

- **src/components/layout/Header.tsx** - Top header bar
  - User profile dropdown
  - Notification bell
  - Online/offline indicator

- **src/components/layout/DashboardLayout.tsx** - Main layout wrapper
  - Sidebar + Header + Content area
  - Responsive design

### Authentication Components (2 files)
- **src/components/auth/LoginPage.tsx** - Login form
  - Email/password validation
  - Remember me option
  - Error handling

- **src/components/auth/ProtectedRoute.tsx** - Route protection
  - Role-based access control
  - Redirect to login
  - Forbidden page

## Documentation (2 files)

- **SETUP.md** - Complete setup and development guide
- **FILES_INDEX.md** - This file

---

## Quick Statistics

- **Total Files**: 35+
- **Source Files**: 23
- **Configuration Files**: 10
- **Lines of Code**: 1066+
- **TypeScript Interfaces**: 65+
- **Components**: 18
- **API Endpoints**: 14+ resources

## Directory Tree

```
frontend/
├── public/
│   └── manifest.json
├── src/
│   ├── components/
│   │   ├── auth/
│   │   │   ├── LoginPage.tsx
│   │   │   └── ProtectedRoute.tsx
│   │   ├── common/
│   │   │   ├── Alert.tsx
│   │   │   ├── Badge.tsx
│   │   │   ├── Button.tsx
│   │   │   ├── Card.tsx
│   │   │   ├── EmptyState.tsx
│   │   │   ├── Input.tsx
│   │   │   ├── LoadingSpinner.tsx
│   │   │   ├── Modal.tsx
│   │   │   ├── Select.tsx
│   │   │   ├── Table.tsx
│   │   │   └── Textarea.tsx
│   │   └── layout/
│   │       ├── DashboardLayout.tsx
│   │       ├── Header.tsx
│   │       └── Sidebar.tsx
│   ├── contexts/
│   │   └── AuthContext.tsx
│   ├── hooks/
│   │   └── useAuth.ts
│   ├── lib/
│   │   ├── api.ts
│   │   └── utils.ts
│   ├── stores/
│   │   └── uiStore.ts
│   ├── types/
│   │   └── index.ts
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── .env.example
├── .gitignore
├── FILES_INDEX.md
├── SETUP.md
├── index.html
├── package.json
├── postcss.config.js
├── tailwind.config.js
├── tsconfig.json
├── tsconfig.node.json
└── vite.config.ts
```

## File Descriptions

### Key Files by Purpose

#### Routing & Navigation
- `src/App.tsx` - All 30+ route definitions
- `src/components/layout/Sidebar.tsx` - Navigation menu
- `src/components/auth/ProtectedRoute.tsx` - Route guards

#### Authentication & Security
- `src/contexts/AuthContext.tsx` - Auth state and logic
- `src/components/auth/LoginPage.tsx` - Login UI
- `src/lib/api.ts` - Token management and refresh

#### UI Components
- `src/components/common/` - Reusable components
- `src/components/layout/` - Page layout components
- `src/index.css` - Global styles

#### API & Data
- `src/lib/api.ts` - All API endpoints
- `src/types/index.ts` - All TypeScript types
- `src/stores/uiStore.ts` - Client state

#### Configuration
- `vite.config.ts` - Build configuration
- `tailwind.config.js` - Styling setup
- `tsconfig.json` - TypeScript setup
- `package.json` - Dependencies

## Import Paths

All imports use path aliases:
- `@/` → `src/`
- Example: `import { Button } from '@/components/common/Button'`

## Main Routes

### Public
- `/login` - Login page

### Protected (role-based)
- `/dashboard` - Main dashboard
- `/students`, `/students/:id` - Student management
- `/teachers`, `/teachers/:id` - Teacher management
- `/classes`, `/classes/:id` - Class management
- `/attendance`, `/attendance/mark/:classId` - Attendance
- `/grades`, `/grades/entry/:classId/:subjectId` - Grades
- `/finance`, `/finance/student/:studentId` - Finance
- `/admissions` - Admissions
- `/events` - Events
- `/announcements` - Announcements
- `/risk-dashboard` - Risk management
- `/reports` - Reports
- `/parent` - Parent portal
- `/settings` - Settings
- `/users` - User management

## Development Workflow

1. **Setup**: `npm install` → `npm run dev`
2. **Create Page**: Add route in `src/App.tsx`
3. **Add API**: Add endpoints in `src/lib/api.ts`
4. **Create Types**: Define in `src/types/index.ts`
5. **Build UI**: Use components from `src/components/common/`
6. **Style**: Use Tailwind classes + `src/index.css`
7. **Test**: `npm run test`
8. **Build**: `npm run build`

## Dependencies

### Production
- react, react-dom, react-router-dom
- @tanstack/react-query
- zustand
- react-hook-form, @hookform/resolvers
- zod
- axios
- date-fns, lucide-react
- clsx, tailwind-merge
- idb

### Development
- typescript, @types/react, @types/react-dom
- vite, @vitejs/plugin-react
- tailwindcss, postcss, autoprefixer
- vitest, @testing-library/react, @testing-library/jest-dom
- jsdom
