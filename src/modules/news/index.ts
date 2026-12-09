import { isModuleVisible } from '@core/domain/visibility';
import { defineModule } from '@core/modules';
import { admin } from './admin';
import { events } from './events';
import { newsRepository } from './repository';
import { NEWS_ROUTE, POST_ROUTE } from './routes';
import { listPosts, postSchema } from './schema';
import { isPostVisible, visiblePosts } from './view';

export default defineModule({
  key: 'news',
  audience: 'public',
  order: 25,
  schema: postSchema,
  repository: newsRepository,
  async isVisible({ locale }) {
    return isModuleVisible({ items: await listPosts(), item: isPostVisible(locale) });
  },
  async pages({ locale }) {
    const posts = visiblePosts(await listPosts(), locale);
    return [
      {
        route: NEWS_ROUTE,
        nav: 'ui.nav.news',
        load: () => import('./components/PageNews.astro'),
      },
      ...posts.map((post) => ({
        route: POST_ROUTE,
        params: { slug: post.slug },
        data: post,
        load: () => import('./components/DetailPost.astro'),
      })),
    ];
  },
  homeSection: { order: 25, load: () => import('./components/HomeLatestNews.astro') },
  feeds: [
    {
      type: 'rss',
      path: { es: 'noticias/rss.xml', en: 'news/rss.xml' },
      render: async ({ locale }) => (await import('./feed')).newsRss(locale),
    },
  ],
  admin,
  events,
});
