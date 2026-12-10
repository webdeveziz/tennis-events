import type { ThemeConfig } from 'antd'
import { palette } from './palette'

/**
 * Тема antd. Компоненты antd берут цвета и скругления отсюда, поэтому
 * красить их инлайн-стилями не нужно — меняется токен, меняется всё.
 */
export const theme: ThemeConfig = {
  token: {
    colorPrimary: palette.primary,
    colorLink: palette.primary,
    colorError: palette.danger,
    colorWarning: palette.warning,
    colorTextBase: palette.ink,
    colorBgLayout: palette.surface,
    borderRadius: 10,
    fontFamily:
      "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  },
  components: {
    Layout: {
      headerBg: '#ffffff',
      headerPadding: '0 16px',
    },
  },
}
