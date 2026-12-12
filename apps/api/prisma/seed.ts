import { PrismaClient, type Prisma } from '@prisma/client'
import argon2 from 'argon2'

/**
 * Демо-данные для разработки.
 *
 * Запуск: yarn db:seed
 *
 * Два правила, которые здесь важны:
 *
 *  1. НИКАКИХ абсолютных дат. Всё считается от Date.now(). Сид с датами
 *     вида 2024-12-28 через месяц показывает пустой каталог: все события
 *     уже «прошли», и демо выглядит сломанным.
 *
 *  2. Сид идемпотентен — его можно запускать сколько угодно раз. Поэтому
 *     он сначала чистит свои таблицы, а пользователей создаёт через
 *     upsert по почте.
 */

const prisma = new PrismaClient()

const DEMO_PASSWORD = 'tennis2025'

/** Сдвиг от «сейчас» в днях, с фиксацией часа — чтобы даты читались, а не считались. */
const at = (days: number, hour: number): Date => {
  const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000)
  date.setHours(hour, 0, 0, 0)
  return date
}

const rubles = (value: number): number => value * 100

const main = async (): Promise<void> => {
  const passwordHash = await argon2.hash(DEMO_PASSWORD, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  })

  /**
   * Порядок удаления важен: сначала то, что ссылается, потом то, на что
   * ссылаются. Иначе внешние ключи не дадут удалить строку.
   */
  await prisma.payment.deleteMany()
  await prisma.booking.deleteMany()
  await prisma.event.deleteMany()

  const users: Prisma.UserCreateInput[] = [
    {
      email: 'organizer@tennis.local',
      passwordHash,
      displayName: 'Марина Белова',
      role: 'organizer',
      level: 'advanced',
      rating: 1780,
      phone: '+79990000101',
    },
    {
      email: 'coach@tennis.local',
      passwordHash,
      displayName: 'Артём Лисицын',
      role: 'organizer',
      level: 'advanced',
      rating: 1840,
      phone: '+79990000102',
    },
    {
      email: 'player@tennis.local',
      passwordHash,
      displayName: 'Ник Соколов',
      role: 'player',
      level: 'intermediate',
      rating: 1350,
    },
    {
      email: 'anna@tennis.local',
      passwordHash,
      displayName: 'Анна Гурьева',
      role: 'player',
      level: 'beginner',
      rating: 1150,
    },
    {
      email: 'pavel@tennis.local',
      passwordHash,
      displayName: 'Павел Дорн',
      role: 'player',
      level: 'intermediate',
      rating: 1420,
    },
    {
      email: 'admin@tennis.local',
      passwordHash,
      displayName: 'Администратор',
      role: 'admin',
      level: 'advanced',
      rating: 1500,
    },
  ]

  // Демо-адреса ненастоящие, письмо по ним не дойдёт — считаем их подтверждёнными.
  const verified = users.map((data) => ({ ...data, emailVerifiedAt: new Date() }))
  const created = await Promise.all(
    verified.map((data) =>
      prisma.user.upsert({ where: { email: data.email }, update: data, create: data }),
    ),
  )

  const byEmail = new Map(created.map((user) => [user.email, user]))
  const marina = byEmail.get('organizer@tennis.local')!
  const artem = byEmail.get('coach@tennis.local')!
  const nik = byEmail.get('player@tennis.local')!
  const anna = byEmail.get('anna@tennis.local')!
  const pavel = byEmail.get('pavel@tennis.local')!

  const events: Prisma.EventCreateInput[] = [
    {
      title: 'Американка вечером, средний уровень',
      description:
        'Классическая американка: каждый играет с каждым короткие сеты, партнёры меняются. ' +
        'Приносите свои ракетки, мячи от организатора. После игры обычно идём пить чай.',
      startsAt: at(2, 19),
      durationMinutes: 120,
      priceKopecks: rubles(1200),
      maxPlayers: 8,
      level: 'intermediate',
      format: 'american',
      venueName: 'Теннисный центр «Крылатское»',
      venueAddress: 'Москва, ул. Крылатская, 10',
      venueLat: 55.7557,
      venueLng: 37.4165,
      contactPhone: '+79990000101',
      organizer: { connect: { id: marina.id } },
    },
    {
      title: 'Утренний круговой турнир',
      description:
        'Круговая система, четыре игрока, два часа корта. Подходит тем, кто уверенно держит ' +
        'розыгрыш и хочет посчитать очки, а не просто покатать мяч.',
      startsAt: at(4, 9),
      durationMinutes: 120,
      priceKopecks: rubles(1500),
      maxPlayers: 4,
      level: 'advanced',
      format: 'round_robin',
      venueName: 'Корты в Лужниках',
      venueAddress: 'Москва, Лужнецкая наб., 24',
      venueLat: 55.7158,
      venueLng: 37.5536,
      contactPhone: '+79990000102',
      organizer: { connect: { id: artem.id } },
    },
    {
      title: 'Новичковая американка',
      description:
        'Для тех, кто занимается меньше года. Темп спокойный, организатор подсказывает по ходу ' +
        'игры. Ракетку можно взять напрокат на месте.',
      startsAt: at(6, 18),
      durationMinutes: 90,
      priceKopecks: rubles(900),
      maxPlayers: 6,
      level: 'beginner',
      format: 'american',
      venueName: 'Теннисный клуб «Сокольники»',
      venueAddress: 'Москва, Сокольнический Вал, 1',
      venueLat: 55.7889,
      venueLng: 37.6799,
      contactPhone: '+79990000101',
      organizer: { connect: { id: marina.id } },
    },
    {
      title: 'Турнир выходного дня, сетка на вылет',
      description:
        'Олимпийская система, сетка на восемь человек. Три сета до шести, тай-брейк при 6:6. ' +
        'Победителю — оплаченный час корта в следующем месяце.',
      startsAt: at(9, 11),
      durationMinutes: 240,
      priceKopecks: rubles(2500),
      maxPlayers: 8,
      level: 'advanced',
      format: 'tournament',
      venueName: 'Академия тенниса на Ходынке',
      venueAddress: 'Москва, Ходынский бул., 4',
      venueLat: 55.7897,
      venueLng: 37.5305,
      contactPhone: '+79990000102',
      organizer: { connect: { id: artem.id } },
    },
    {
      title: 'Крытые корты: американка под крышей',
      description:
        'Играем вне зависимости от погоды. Хард, крытый ангар, нормальный свет. ' +
        'Уровень смешанный, но совсем новичкам будет быстро.',
      startsAt: at(12, 20),
      durationMinutes: 120,
      priceKopecks: rubles(1800),
      maxPlayers: 8,
      level: 'intermediate',
      format: 'american',
      venueName: 'Спорткомплекс «Олимпийский парк»',
      venueAddress: 'Москва, Мичуринский просп., 20',
      venueLat: 55.6936,
      venueLng: 37.4961,
      contactPhone: '+79990000101',
      organizer: { connect: { id: marina.id } },
    },
    {
      title: 'Прошедшая игра: американка в среду',
      description: 'Событие в прошлом — нужно, чтобы на экране «мои игры» была история.',
      startsAt: at(-5, 19),
      durationMinutes: 120,
      priceKopecks: rubles(1200),
      maxPlayers: 8,
      level: 'intermediate',
      format: 'american',
      status: 'completed',
      venueName: 'Теннисный центр «Крылатское»',
      venueAddress: 'Москва, ул. Крылатская, 10',
      venueLat: 55.7557,
      venueLng: 37.4165,
      organizer: { connect: { id: marina.id } },
    },
    {
      title: 'Черновик: турнир в конце месяца',
      description: 'Не опубликовано — в каталоге этого события быть не должно.',
      startsAt: at(20, 10),
      durationMinutes: 180,
      priceKopecks: rubles(2000),
      maxPlayers: 8,
      level: 'advanced',
      format: 'tournament',
      status: 'draft',
      venueName: 'Корты в Лужниках',
      venueAddress: 'Москва, Лужнецкая наб., 24',
      venueLat: 55.7158,
      venueLng: 37.5536,
      organizer: { connect: { id: artem.id } },
    },
  ]

  const savedEvents = await Promise.all(events.map((data) => prisma.event.create({ data })))

  const evening = savedEvents[0]!
  const morning = savedEvents[1]!
  const beginners = savedEvents[2]!
  const past = savedEvents[5]!

  /**
   * Срок оплаты демо-брони — сутки, а не настоящие 30 минут: иначе через
   * полчаса после сидов фоновая задача отменила бы её, и состояние «ждёт
   * оплаты» было бы негде посмотреть. Но не позже начала события.
   */
  const demoPaymentDueAt = new Date(
    Math.min(Date.now() + 24 * 60 * 60 * 1000, evening.startsAt.getTime()),
  )

  /** Разные состояния броней — чтобы на фронте было что отрисовывать. */
  await prisma.booking.createMany({
    data: [
      { eventId: evening.id, userId: nik.id, status: 'paid' },
      { eventId: evening.id, userId: pavel.id, status: 'paid' },
      { eventId: evening.id, userId: anna.id, status: 'pending', paymentDueAt: demoPaymentDueAt },
      { eventId: morning.id, userId: pavel.id, status: 'paid' },
      { eventId: beginners.id, userId: anna.id, status: 'paid' },
      { eventId: past.id, userId: nik.id, status: 'paid' },
    ],
  })

  console.log(`Готово: ${created.length} пользователей, ${savedEvents.length} событий.`)
  console.log(`Демо-вход: organizer@tennis.local / ${DEMO_PASSWORD}`)
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
