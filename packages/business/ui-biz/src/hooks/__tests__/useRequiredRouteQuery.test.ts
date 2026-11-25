import { effectScope, type EffectScope, reactive } from 'vue';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useRequiredRouteQuery } from '../useRequiredRouteQuery';

const OWN_PATH = '/payment/merchant/app/manage';
const LIST_PATH = '/payment/merchant';
const MESSAGE_KEY = 'payment.merchant.app.requiredAppId';

interface TestRoute {
  fullPath: string;
  meta: { fullPathKey?: boolean };
  path: string;
  query: Record<string, string>;
}

// 路由是全局可变对象, 用 reactive 模拟导航; 工厂在调用时才取 mocks.route, 故不放进 vi.hoisted
const mocks = vi.hoisted(() => ({
  message: { warning: vi.fn() },
  push: vi.fn(),
  route: null as unknown as TestRoute,
}));

// 本用例按单页签菜单(fullPathKey=false, 页签 key = path)建实例: 同一实例会经历切走与切回
mocks.route = reactive<TestRoute>({
  fullPath: OWN_PATH,
  meta: { fullPathKey: false },
  path: OWN_PATH,
  query: {},
});

vi.mock('@vben/stores', () => ({
  getTabKey: (route: TestRoute) =>
    route.meta.fullPathKey === false ? route.path : route.fullPath,
}));
// open 侧文案走 i18n: $t 取到的就是 messageKey 本身, 便于断言提示文案已按 key 渲染
vi.mock('@vben/locales', () => ({
  $t: (key: string) => key,
}));
vi.mock('vue-router', () => ({
  useRoute: () => mocks.route,
  useRouter: () => ({ push: mocks.push }),
}));
vi.mock('../useMessage', () => ({
  useMessage: () => ({ message: mocks.message }),
}));

function navigate(path: string, query: Record<string, string> = {}) {
  const search = new URLSearchParams(query).toString();
  mocks.route.path = path;
  mocks.route.query = query;
  mocks.route.fullPath = search ? `${path}?${search}` : path;
}

/** 整页打开: 路由先就位, 再创建页面实例(setup 时捕获所属 path 与页签 key) */
function openPage(query: Record<string, string>) {
  navigate(OWN_PATH, query);
  const scope = effectScope();
  scopes.push(scope);
  return scope.run(() =>
    useRequiredRouteQuery({
      fallbackPath: LIST_PATH,
      keys: ['appId'],
      messageKey: MESSAGE_KEY,
    }),
  )!;
}

let scopes: EffectScope[] = [];

describe('useRequiredRouteQuery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    for (const scope of scopes) {
      scope.stop();
    }
    scopes = [];
  });

  it('reports missing params and warns while the tab is active', () => {
    const context = openPage({});
    expect(context.isRouteActive.value).toBe(true);
    expect(context.isValid.value).toBe(false);
    expect(mocks.message.warning).toHaveBeenCalledTimes(1);
    expect(mocks.message.warning).toHaveBeenCalledWith(MESSAGE_KEY);
    context.goFallback();
    expect(mocks.push).toHaveBeenCalledWith(LIST_PATH);
  });

  it('keeps the last active verdict while the tab is inactive', () => {
    // 带参页切走: 仍然有效, 缓存实例照常保留正文
    const valid = openPage({ appId: 'A1' });
    expect(valid.isValid.value).toBe(true);
    navigate('/workspace');
    expect(valid.isRouteActive.value).toBe(false);
    expect(valid.isValid.value).toBe(true);

    // 缺参页切走: 必须保持无效——失活时若恒返回 true, 占位会在离场过渡中被换成整页正文
    const missing = openPage({});
    expect(missing.isValid.value).toBe(false);
    navigate('/workspace');
    expect(missing.isValid.value).toBe(false);
    // 其它页面带着同名参数经过, 也不得把缓存中的缺参页判成有效
    navigate('/other/page', { appId: 'A2' });
    expect(missing.isValid.value).toBe(false);
    // 失活期间 query 沿用最近一次激活时的取值, 不跟着全局路由变化
    expect(missing.query.value.appId).toBe('');

    // 切回本页仍然缺参: 结论不变; 同页签内补上参数: 转为有效
    navigate(OWN_PATH);
    expect(missing.isValid.value).toBe(false);
    navigate(OWN_PATH, { appId: 'A1' });
    expect(missing.isValid.value).toBe(true);
    expect(missing.query.value.appId).toBe('A1');
  });
});
