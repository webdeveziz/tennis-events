import type { Dictionary } from '../types'

export const en: Dictionary = {
  app: {
    name: 'Tennis Events',
    tagline: 'Amateur tournaments near you',
  },
  nav: {
    catalog: 'Events',
  },
  language: {
    label: 'Language',
    ru: 'Русский',
    en: 'English',
  },
  auth: {
    login: 'Sign in',
    logout: 'Sign out',
    title: 'Sign in',
    email: 'Email',
    password: 'Password',
    submit: 'Sign in',
    invalidCredentials: 'Wrong email or password',
  },
  catalog: {
    title: 'Upcoming events',
    level: 'Level',
    format: 'Format',
    anyLevel: 'Any level',
    anyFormat: 'Any format',
    seats: 'Seats: {{taken}} of {{max}}',
    full: 'Full — join the waitlist',
    free: 'Free',
    empty: 'No events match these filters',
  },
  levels: {
    beginner: 'Beginner',
    intermediate: 'Intermediate',
    advanced: 'Advanced',
  },
  formats: {
    american: 'Americano',
    round_robin: 'Round robin',
    tournament: 'Tournament',
  },
  common: {
    retry: 'Retry',
  },
  notFound: {
    title: 'Page not found',
    back: 'Go home',
  },
  errors: {
    network_error: 'No connection to the server. Check your internet and try again.',
    unexpected_response: 'The server sent an unexpected response. Try again later.',
    too_many_requests: 'Too many attempts. Please wait a bit.',
    internal_error: 'Something broke on the server. We are on it.',
    upstream_error: 'An external service is not responding. Try again later.',
    default: 'Something went wrong.',
  },
}
