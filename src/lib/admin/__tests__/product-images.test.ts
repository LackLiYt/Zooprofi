import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildImageQueries,
  officialDomainFor,
  pickBestImage,
  rankImageCandidates,
  type ImageSearchResult,
} from '../product-images'

test('builds an official-site query first for known brands', () => {
  assert.equal(officialDomainFor('Royal Canin'), 'royalcanin.com')
  assert.equal(officialDomainFor("Hill's"), 'hillspet.com')
  assert.equal(officialDomainFor('Невідомий бренд'), null)

  assert.deepEqual(buildImageQueries('Royal Canin Gastro Intestinal Low Fat 420g', 'Royal Canin'), [
    'Royal Canin Gastro Intestinal Low Fat 420g site:royalcanin.com',
    'Royal Canin Gastro Intestinal Low Fat 420g',
  ])
  assert.deepEqual(buildImageQueries('Acana Heritage Adult Large Breed 17kg', 'Acana'), [
    'Acana Heritage Adult Large Breed 17kg site:acana.com',
    'Acana Heritage Adult Large Breed 17kg',
  ])
  assert.deepEqual(buildImageQueries('Whiskas Пауч з яловичиною 85g', 'Whiskas'), [
    'Whiskas Пауч з яловичиною 85g site:whiskas.com',
    'Whiskas Пауч з яловичиною 85g',
  ])
  assert.deepEqual(buildImageQueries('Сухий корм 1кг', 'Невідомий'), [
    'Сухий корм 1кг Невідомий',
  ])
})

test('ranks a matching official packshot above unrelated images and skips logos/svg', () => {
  const officialPackshot =
    'https://cdn.royalcanin-weshare-online.io/x/v7/vhn-gi-low-fat-420g-can-dog-loaf-b1-mv2'
  const results: ImageSearchResult[] = [
    {
      title: 'Royal Canin logo',
      url: 'https://www.royalcanin.com/ua',
      image: 'https://cdn.royalcanin-weshare-online.io/logo.svg',
      width: 512,
      height: 512,
    },
    {
      title: 'Royal Canin | Про бренд',
      url: 'https://www.royalcanin.com/ua/about-us',
      image: 'https://cdn.royalcanin-weshare-online.io/about-banner.png',
      width: 1200,
      height: 600,
    },
    {
      title: 'Gastrointestinal Low Fat | Royal Canin UK',
      url: 'https://www.royalcanin.com/uk/dogs/products/vet-products/gastrointestinal-low-fat-4029',
      image: officialPackshot,
      width: 800,
      height: 800,
    },
    {
      title: 'Royal Canin Gastro Intestinal Low Fat 420g',
      url: 'https://zoobaze.lt/p/royal-canin-vd-dog-gastro-intestinal-low-fat',
      image: 'https://zoobaze.lt/img/pack.jpg',
      width: 800,
      height: 800,
    },
  ]

  const ranked = rankImageCandidates(results, 'Royal Canin Gastro Intestinal Low Fat 420g', 'Royal Canin')
  assert.equal(ranked[0]?.image, officialPackshot)
  assert.ok(!ranked.some((r) => r.image.includes('logo.svg')))

  const picked = pickBestImage(results, 'Royal Canin Gastro Intestinal Low Fat 420g', 'Royal Canin')
  assert.equal(picked?.image, officialPackshot)
})

test('prefers a candidate with the matching pack weight and ignores tiny images', () => {
  const results: ImageSearchResult[] = [
    {
      title: 'Hill\'s Science Plan Adult Large Breed 14kg',
      url: 'https://www.hillspet.com/dog-food/science-plan-adult-large-breed-dry',
      image: 'https://www.hillspet.com/img/14kg-pack.png',
      width: 800,
      height: 800,
    },
    {
      title: 'Hill\'s Science Plan Adult Large Breed 2kg',
      url: 'https://www.hillspet.com/dog-food/science-plan-adult-large-breed-2kg',
      image: 'https://www.hillspet.com/img/2kg-pack.png',
      width: 800,
      height: 800,
    },
    {
      title: 'Hill\'s 14kg tiny thumb',
      url: 'https://www.hillspet.com/dog-food/science-plan-adult-large-breed-14kg',
      image: 'https://www.hillspet.com/img/tiny-14kg.jpg',
      width: 120,
      height: 120,
    },
  ]

  const picked = pickBestImage(results, "Hill's Science Plan Adult Large Breed 14kg", "Hill's")
  assert.equal(picked?.image, 'https://www.hillspet.com/img/14kg-pack.png')
})
