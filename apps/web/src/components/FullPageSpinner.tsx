import { Spin } from 'antd'

/** Крутилка на весь экран — пока приложение выясняет, кто пользователь. */
export const FullPageSpinner = () => (
  <div className="flex min-h-screen items-center justify-center">
    <Spin size="large" />
  </div>
)
