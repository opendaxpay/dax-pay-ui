import type { ComputedRef, Ref } from 'vue';

import type { QueryField } from '../components/query/query';

import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { $t } from '@vben/locales';

import { useDynamicTabTitle } from './use-dynamic-tab-title';
import { useOwnRouteQuery } from './useOwnRouteQuery';

/**
 * 删除对象上的动态键(eslint 的 no-dynamic-delete 禁止 `delete obj[key]`, 统一走 Reflect)
 */
function removeKey(target: Record<string, any>, key: string) {
  Reflect.deleteProperty(target, key);
}

/** 作用域商户信息(名称回显) */
export interface ContextScopeMerchantInfo {
  mchName?: null | string;
}

/**
 * 主体名称解析器: 按上下文键提供(门店名/应用名), 返回展示名
 *
 * 解析失败返回 undefined, 提示条与页签标题回落为编号
 */
export type ContextScopeNameResolver = (
  value: string,
  values: Record<string, string>,
) => Promise<null | string | undefined>;

/** 各上下文键的主体名词条(提示条主体描述用) */
const SCOPE_KEY_LABEL_KEYS: Record<string, string> = {
  appId: 'components.contextScope.app',
  mchNo: 'components.contextScope.mch',
  storeNo: 'components.contextScope.store',
};

/** 提示条主体描述的拼接顺序(上级在前) */
const SCOPE_TEXT_ORDER: string[] = ['mchNo', 'storeNo', 'appId'];

/** 页签标题取「最深一层」的主体名: 门店入口显示门店名, 商户入口显示商户名 */
const SCOPE_LABEL_PRIORITY: string[] = ['storeNo', 'appId', 'mchNo'];

/** 上下文实例的重查入口(参数为跳转目标的上下文键值) */
type ScopeReloader = (target: Record<string, string>) => void;

/**
 * 同一路由各上下文实例的重查登记(按路由 path 分组)
 *
 * 一个上下文 = 一个页签 = 一个被 keep-alive 缓存的实例; 跳到已打开的页签只是激活它, 不会自动重查,
 * 生成/认领后「前往查看」需要通知被跳到的那个实例重查才能看到新对象
 */
const scopeReloaders = new Map<string, Set<ScopeReloader>>();

export interface UseContextScopeOptions {
  /** URL 上下文参数名(携带时进入作用域锁定), 如 ['mchNo', 'storeNo'] */
  entryKeys: string[];
  /** URL 同时带多个上下文键时只取第一个有值的(互斥主体, 如业务日志的商户/门店二选一) */
  firstKeyOnly?: boolean;
  /** 页签标题主体名取哪个上下文键(缺省按 storeNo > appId > mchNo > entryKeys 顺序取最深一层) */
  labelKey?: string;
  /** 随 URL 带入的展示名参数名(上下文键 → query 参数名, 如 channelMchNo → channelMchName) */
  nameParams?: Record<string, string>;
  /** 与本页查询区共享的查询条件对象(锁定值在此写入回显) */
  queryForm: Ref<Record<string, any>>;
  /** 上下文值变化后的重查回调(同页签被另一上下文激活时触发) */
  reload?: () => void;
  /** 商户信息解析器(名称回显); 不传则只锁定 URL 带入字段 */
  resolveMerchant?: (mchNo: string) => Promise<ContextScopeMerchantInfo | undefined>;
  /** 按上下文键的名称解析器(门店名/应用名); 未提供的键回落为编号 */
  resolveName?: Record<string, ContextScopeNameResolver>;
  /** 所属路由 path(多入口共用同一组件时传数组), 缺省取组件 setup 时的 route.path */
  routePath?: string | string[];
  /** 页签标题的功能名后缀, 缺省取菜单标题(route.meta.title) */
  title?: string;
}

export interface ContextScopeHandle {
  /** 作用域是否激活(URL 带入了上下文参数) */
  active: ComputedRef<boolean>;
  /** 锁定字段的打 disabled + 前移排序(返回新数组, 不改入参) */
  applyLock: (fields: QueryField[]) => QueryField[];
  /**
   * 新对象是否会被锁定值挡住(归属字段与锁定值不一致即被挡住, 如门店上下文里生成不挂门店的码牌)
   *
   * 页内新增/生成成功后先判定: 被锁定挡住时不改当前页签, 提示并提供跳转
   */
  blockedByLock: (owner: Record<string, string | undefined>) => boolean;
  /** 清除未锁定上下文键的手动筛选值(不导航、不动锁定值); 返回是否有改动 */
  clearManualFilters: () => boolean;
  /**
   * 退出上下文: 在新页签打开(已有则激活)仅保留 keep 的页面, 当前页签原样保留
   *
   * 不传 keep 即「查看全部」; 只退一层时传保留键(如终端从门店层退到商户层传 { mchNo })。
   * 传 `reload: true` 时, 跳到的页签此前已打开(只是被激活)会让它重查——用于生成/认领后「前往查看」新对象;
   * 「查看全部」不传, 保留目标页签原有的筛选状态
   */
  exitScope: (keep?: Record<string, string>, exitOptions?: { reload?: boolean }) => Promise<void>;
  /** 某上下文键当前是否被锁定(URL 带入且非空) */
  isLocked: (key: string) => boolean;
  /** 当前锁定的查询字段 */
  lockedKeys: ComputedRef<string[]>;
  /** 当前锁定的上下文值(只读, 供提示条文案使用) */
  lockedValues: ComputedRef<Record<string, string>>;
  /** 当前作用域商户名(未取到/无商户时为空串) */
  merchantName: ComputedRef<string>;
  /** URL 带入的商户号(空=非商户上下文进入) */
  presetMchNo: Ref<string>;
  /** 重置: 只保留当前锁定字段的值(不退出作用域) */
  resetQuery: () => void;
  /** 页签标题用的主体名: 取最深一层锁定键(未锁定为空串); 传 labelKey 时固定取该键 */
  scopeLabel: ComputedRef<string>;
  /** 某上下文键的主体名(解析失败回落编号, 未锁定为空串) */
  scopeName: (key: string) => string;
  /** 提示条主体描述, 如「商户「测试商户」门店「XX店」」(只含锁定键) */
  scopeText: ComputedRef<string>;
}

/**
 * 台账页上下文作用域锁定
 *
 * 一个上下文 = 一个独立页签 = 一个独立组件实例: 从商户/门店/应用上下文带参(URL query)
 * 跳入时, 锁定「带入的那一层 + 它的所有上级」, 锁定字段打 disabled 并前置展示, 下级筛选保持可选;
 * 菜单直连(无上下文参数)行为不变。使用页所在菜单须 query_sync=false(不同上下文各开页签)
 * 且 keep_alive=true(各页签各自保缓存)。
 *
 * - 锁定只来自 URL 带入: 页内手动筛选只是普通查询, 不进提示条、不改标题
 * - 页签标题主体名缺省取最深一层锁定键; `labelKey` 可固定主体键(如通道商户子页取通道商户),
 *   `nameParams` 可从 URL 直接带入展示名(不必再调名称解析)
 * - 页面内不得再改 URL(router.replace/push 改 query 会裂出新页签并重建实例)
 * - 「查看全部」用 [ContextScopeHandle#exitScope] 打开新页签, 当前页签不动
 *
 * keep_alive 缓存页注意: 内部统一走 [useOwnRouteQuery] 的页签 key 门控, 只有当前页签就是本实例时才读取 query。
 */
export function useContextScope(options: UseContextScopeOptions): ContextScopeHandle {
  const route = useRoute();
  const router = useRouter();
  // 页签标题「主体名 · 菜单名」: 后缀缺省取菜单标题
  const { setTabObjectTitle } = useDynamicTabTitle(options.title);
  // 缓存页门控: 本页签未激活时 query 为 undefined, 避免被别的页签的 query 触发串页
  const scopeQuery = useOwnRouteQuery(options.routePath);
  // 当前锁定的上下文值; 空对象 = 未进入作用域
  const scopeValues = ref<Record<string, string>>({});
  const merchantInfo = ref<ContextScopeMerchantInfo>();
  // 各锁定键的展示名(先按编号回填, 名称解析成功后覆盖)
  const nameMap = ref<Record<string, string>>({});
  // URL 带入的商户号
  const presetMchNo = ref('');
  let resolveSeq = 0;
  let nameSeq = 0;

  const lockedKeys = computed(() => options.entryKeys.filter((key) => !!scopeValues.value[key]));

  const active = computed(() => lockedKeys.value.length > 0);
  const lockedValues = computed(() => ({ ...scopeValues.value }));
  const merchantName = computed(() => merchantInfo.value?.mchName ?? '');

  /**
   * 某上下文键的主体名: 仅锁定键有值; 商户名取商户信息解析结果, 其余键取名称解析结果, 失败回落编号
   */
  function scopeName(key: string): string {
    if (!scopeValues.value[key]) {
      return '';
    }
    if (key === 'mchNo' && merchantName.value) {
      return merchantName.value;
    }
    return nameMap.value[key] ?? scopeValues.value[key];
  }

  // 提示条主体描述: 按锁定键取「主体词条 + 展示名」逐段拼接, 多段以空格连接(顺序见 SCOPE_TEXT_ORDER)
  const scopeText = computed(() =>
    SCOPE_TEXT_ORDER.filter((key) => !!scopeValues.value[key])
      .map((key) => {
        const labelKey = SCOPE_KEY_LABEL_KEYS[key];
        return $t('components.contextScope.segment', {
          label: labelKey ? $t(labelKey) : key,
          value: scopeName(key),
        });
      })
      .join(' '),
  );

  const scopeLabel = computed(() => {
    // 显式指定主体键且该键已锁定时固定取它(如投诉子页取通道商户名); 未锁定仍按优先级推断
    if (options.labelKey && scopeValues.value[options.labelKey]) {
      return scopeName(options.labelKey);
    }
    const key = [...SCOPE_LABEL_PRIORITY, ...options.entryKeys].find(
      (item) => !!scopeValues.value[item],
    );
    return key ? scopeName(key) : '';
  });

  /**
   * 读取 URL 上的上下文值(仅本页签激活时)
   */
  function readEntryValues(): Record<string, string> {
    const query = scopeQuery.value;
    if (!query) {
      return {};
    }
    const values: Record<string, string> = {};
    for (const key of options.entryKeys) {
      const value = String(query[key] ?? '').trim();
      if (!value) {
        continue;
      }
      values[key] = value;
      if (options.firstKeyOnly) {
        break;
      }
    }
    return values;
  }

  /**
   * URL 上下文值是否与当前锁定值完全一致(一致=无需重复同步/重查)
   */
  function sameEntryValues(next: Record<string, string>): boolean {
    return options.entryKeys.every((key) => (next[key] ?? '') === (scopeValues.value[key] ?? ''));
  }

  /**
   * 解析锁定键的展示名(商户名由 syncMerchant 负责); nameSeq 作废在途解析, 防止切换上下文后回填旧名称
   */
  async function syncNames() {
    const seq = ++nameSeq;
    const values = scopeValues.value;
    const resolvers = options.resolveName ?? {};
    const next: Record<string, string> = {};
    for (const key of options.entryKeys) {
      if (values[key]) {
        // 优先用 URL 带入的展示名(如工作台磁贴带 channelMchName), 缺失时回落编号
        const param = options.nameParams?.[key];
        const rawName = param ? String(scopeQuery.value?.[param] ?? '').trim() : '';
        next[key] = rawName || values[key];
      }
    }
    nameMap.value = next;
    const resolved = await Promise.all(
      options.entryKeys
        .filter((key) => !!values[key] && !!resolvers[key])
        .map(async (key) => {
          const resolver = resolvers[key];
          const value = values[key];
          if (!resolver || !value) {
            return { key, name: '' };
          }
          const name = await resolver(value, values).catch(() => undefined);
          return { key, name: name ? String(name).trim() : '' };
        }),
    );
    if (seq !== nameSeq) {
      return;
    }
    for (const item of resolved) {
      if (item.name) {
        next[item.key] = item.name;
      }
    }
    nameMap.value = { ...next };
  }

  /**
   * 应用 URL 上下文值: 写入查询条件与锁定集合; 重入可能少带某一层, 旧锁定字段一并移除
   */
  function applyEntryValues(values: Record<string, string>) {
    for (const key of options.entryKeys) {
      if (values[key]) {
        options.queryForm.value[key] = values[key];
      } else {
        removeKey(options.queryForm.value, key);
      }
    }
    scopeValues.value = { ...values };
    presetMchNo.value = values.mchNo ?? '';
    void syncNames();
  }

  /**
   * 解析商户名称
   *
   * 只解析 URL 上下文带入的商户, 手动筛选商户不解析。
   */
  async function syncMerchant(rawMchNo?: string) {
    const mchNo = rawMchNo ? String(rawMchNo).trim() : '';
    const seq = ++resolveSeq;
    merchantInfo.value = undefined;
    if (!mchNo || !options.resolveMerchant) {
      return;
    }
    const info = await options.resolveMerchant(mchNo).catch(() => undefined);
    if (seq !== resolveSeq) {
      return;
    }
    merchantInfo.value = info;
  }

  /**
   * 页签标题「主体名 · 菜单名」: 仅上下文带入时设置(手动改筛选不改标题), 本页签未激活时由标题 hook 跳过
   */
  function applyTitle() {
    const label = scopeLabel.value;
    if (label) {
      setTabObjectTitle(label);
    }
  }

  /**
   * 退出上下文: 在新页签打开(已有则激活)仅保留 keep 的页面
   *
   * 当前页签的筛选、标题、缓存原样保留; 目标页签已存在时命中复用, 保留它原有的筛选状态
   */
  async function exitScope(
    keep: Record<string, string> = {},
    exitOptions: { reload?: boolean } = {},
  ) {
    if (!active.value) {
      return;
    }
    const query: Record<string, string> = {};
    for (const [key, value] of Object.entries(keep)) {
      if (value) {
        query[key] = value;
      }
    }
    await router.push({ path: route.path, query });
    if (!exitOptions.reload) {
      return;
    }
    // 目标页签此前已打开时只是被激活(实例被 keep-alive 缓存, 不会自动重查), 通知它重查以显示新对象;
    // 目标是新开的页签时实例尚未创建, 首次查询由页面挂载时发起
    for (const reload of scopeReloaders.get(route.path) ?? []) {
      reload(query);
    }
  }

  /**
   * 某上下文键当前是否被锁定
   */
  function isLocked(key: string): boolean {
    return lockedKeys.value.includes(key);
  }

  /**
   * 重置查询: 只保留当前锁定字段的值(不退出作用域)
   */
  function resetQuery() {
    const next: Record<string, any> = {};
    for (const key of lockedKeys.value) {
      if (scopeValues.value[key] !== undefined) {
        next[key] = scopeValues.value[key];
      }
    }
    options.queryForm.value = next;
  }

  /**
   * 锁定字段打 disabled 并排到前部(保持各分组内部原相对顺序)
   */
  function applyLock(fields: QueryField[]): QueryField[] {
    const locked = new Set(lockedKeys.value);
    if (locked.size === 0) {
      return fields;
    }
    const marked = fields.map((field) =>
      field.field && locked.has(field.field) ? { ...field, disabled: true } : field,
    );
    const head = marked.filter((field) => !!field.field && locked.has(field.field));
    const rest = marked.filter((field) => !field.field || !locked.has(field.field));
    return [...head, ...rest];
  }

  /**
   * 新对象是否会被锁定值挡住: 锁定键上有值且新对象该层归属与之不一致(含不归属)即被挡住
   */
  function blockedByLock(owner: Record<string, string | undefined>): boolean {
    return options.entryKeys.some(
      (key) => !!scopeValues.value[key] && (owner[key] ?? '') !== scopeValues.value[key],
    );
  }

  /**
   * 清除未锁定上下文键的手动筛选值(不导航、不动锁定值)
   *
   * 手动筛选的归属条件(商户/门店/应用)会挡住不归属它的新对象(如设备入平台库存);
   * 锁定值不在此清除, 被锁定挡住时用 blockedByLock 判定后走提示与跳转
   */
  function clearManualFilters(): boolean {
    let changed = false;
    for (const key of options.entryKeys) {
      if (scopeValues.value[key] || options.queryForm.value[key] === undefined) {
        continue;
      }
      removeKey(options.queryForm.value, key);
      changed = true;
    }
    return changed;
  }

  // setup 带入: 页面 onMounted 首次查询前即完成预置, 菜单直连时为空(行为不变)
  applyEntryValues(readEntryValues());

  // 登记本实例的重查入口: 生成/认领后「前往查看」跳到本上下文页签时由 exitScope 通知重查;
  // 仅当跳转目标的上下文键值与本实例的锁定值完全一致时才重查(即跳到的就是本页签), 未挂载的新实例不响应
  let mounted = false;
  const reloaders = scopeReloaders.get(route.path) ?? new Set<ScopeReloader>();
  scopeReloaders.set(route.path, reloaders);
  const reloadOnExit: ScopeReloader = (target) => {
    if (mounted && options.reload && sameEntryValues(target)) {
      options.reload();
    }
  };
  reloaders.add(reloadOnExit);
  onMounted(() => {
    mounted = true;
  });
  onUnmounted(() => {
    reloaders.delete(reloadOnExit);
  });

  // 同路由另一上下文页签被激活时本实例不会触发(页签 key 门控); 单页签页面(query_sync=true)内上下文变化才重新同步并重查
  watch(scopeQuery, (query) => {
    if (!query) {
      return;
    }
    const next = readEntryValues();
    if (sameEntryValues(next)) {
      // 切回本页签: 标题可能在本页签未激活期间由编号更新为名称(标题 hook 跳过了写入), 补设一次
      applyTitle();
      return;
    }
    applyEntryValues(next);
    options.reload?.();
  });

  // 锁定键展示名变化(编号 -> 名称): 更新页签标题
  watch(scopeLabel, applyTitle, { immediate: true });

  // 商户变化: 解析名称
  // 只解析 URL 上下文带入的商户(锁定值): 页内手动筛选不解析——筛选值可能是 UNBOUND 等哨兵
  // (如码牌「未绑定商户」= mch_no IS NULL), 拿哨兵当商户号调商户查询接口会报「数据不存在」
  watch(
    () => options.queryForm.value.mchNo,
    (mchNo) => {
      const value = mchNo ? String(mchNo) : '';
      if (value !== (scopeValues.value.mchNo ?? '')) {
        return;
      }
      void syncMerchant(value || undefined);
    },
    { immediate: true },
  );

  return {
    active,
    applyLock,
    blockedByLock,
    clearManualFilters,
    exitScope,
    isLocked,
    lockedKeys,
    lockedValues,
    merchantName,
    presetMchNo,
    resetQuery,
    scopeLabel,
    scopeName,
    scopeText,
  };
}
