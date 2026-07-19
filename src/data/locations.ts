export interface Location {
  id: string
  name: string
  address: string
  addressShort: string
  phone: string
  lat: number
  lng: number
  rating: number
  reviewCount: number
  hours: { open: string; close: string }
  features: string[]
  googlePlaceId: string
  imageUrl: string | null
}

export const locations: Location[] = [
  {
    id: 'petrushevycha',
    name: 'Zooprofi',
    address: 'площа Євгена Петрушевича, 5, Львів',
    addressShort: 'пл. Євгена Петрушевича, 5',
    phone: '+38 (050) 720 22 32',
    lat: 49.8383,
    lng: 24.0298,
    rating: 4.6,
    reviewCount: 73,
    hours: { open: '09:00', close: '18:00' },
    features: ['Покупки в магазині', 'Можна забрати в магазині'],
    googlePlaceId: 'ChIJ...petrushevycha',
    imageUrl: null,
  },
  {
    id: 'gorodotska',
    name: 'Zooprofi',
    address: 'вулиця Городоцька, 61, Львів',
    addressShort: 'вул. Городоцька, 61',
    phone: '+38 (050) 720 22 32',
    lat: 49.8370,
    lng: 24.0099,
    rating: 4.2,
    reviewCount: 33,
    hours: { open: '09:00', close: '19:00' },
    features: ['Покупки в магазині', 'Можна забрати в магазині'],
    googlePlaceId: 'ChIJ...gorodotska',
    imageUrl: null,
  },
  {
    id: 'vygovskogo',
    name: 'Zooprofi',
    address: 'вулиця Івана Виговського, 100, Львів',
    addressShort: 'вул. І. Виговського, 100',
    phone: '+38 (050) 720 22 32',
    lat: 49.8591,
    lng: 23.9844,
    rating: 4.6,
    reviewCount: 42,
    hours: { open: '09:00', close: '20:00' },
    features: ['Покупки в магазині'],
    googlePlaceId: 'ChIJ...vygovskogo',
    imageUrl: null,
  },
  {
    id: 'vam',
    name: 'Zooprofi (ТЦ ВАМ)',
    address: 'проспект Червоної Калини, 62, 2 поверх, Львів',
    addressShort: 'пр. Червоної Калини, 62 (ТЦ ВАМ)',
    phone: '+38 (050) 720 22 32',
    lat: 49.8224,
    lng: 24.0534,
    rating: 5.0,
    reviewCount: 5,
    hours: { open: '09:00', close: '20:00' },
    features: ['Покупки в магазині', 'Можна забрати в магазині'],
    googlePlaceId: 'ChIJ...vam',
    imageUrl: null,
  },
]
