import { Button, Result } from 'antd'

interface ErrorStateProps {
  message: string
  /** Подпись и действие кнопки. Без действия кнопки нет вовсе. */
  action?: { label: string; onClick: () => void }
}

/** Ошибка загрузки вместо содержимого блока — с возможностью повторить. */
export const ErrorState = ({ message, action }: ErrorStateProps) => (
  <Result
    status="warning"
    title={message}
    extra={
      action ? (
        <Button type="primary" onClick={action.onClick}>
          {action.label}
        </Button>
      ) : null
    }
  />
)
