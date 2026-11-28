import type { Ref } from 'vue';

import { computed, ref, watch } from 'vue';

import { useDebounceFn } from '@vueuse/core';

/** 远程选项加载器的通用查询参数 */
export interface RemoteOptionQuery {
  [key: string]: any;
  /** 关键字(模糊搜索) */
  keyword?: string;
  /** 返回条数上限 */
  limit?: number;
}

/** 远程选项分页结果(组件消费 records 与 total) */
export interface RemoteOptionPage<TItem> {
  /** 当前关键字命中的选项 */
  records?: TItem[];
  /** 匹配总数 */
  total?: number;
}

/** useRemoteOptions 配置 */
export interface UseRemoteOptionsConfig<TItem> {
  /** 搜索时的公共查询参数(每次请求现算, 如 mchNo/storeNo/includeDisabled) */
  baseQuery?: () => Record<string, any>;
  /** 搜索防抖毫秒, 默认 300 */
  debounceMs?: number;
  /** 依赖值(如 mchNo/storeNo): 变化时清缓存, 并按 keepSelected 决定是否清空已选 */
  dependency?: () => any;
  /**
   * 实体标识(app/store/terminal/user), 用于拼接空态词条 key
   *
   * key 命名约定(与各端 components/query.json 一致):
   * - 权限不足: `components.query.{entityKey}NoPermission`
   * - 无匹配项: `components.query.{entityKey}NotFound`
   * 加载中/加载失败两条为各实体共用: `components.query.loading` / `components.query.loadFailed`。
   */
  entityKey: string;
  /** 回显查不到时的兜底项(用于展示裸编号) */
  fallback?: (value: string) => TItem;
  /** 外部值是否为静态哨兵(extraOptions), 命中时不发起回显查询 */
  isStaticValue?: (value: string) => boolean;
  /** 依赖变化后已选项是否仍有效(默认恒 true=保留) */
  keepSelected?: (item: TItem, next: any) => boolean;
  /** 默认返回条数, 默认 20 */
  limit?: number;
  /** 数据加载器(各端注入接口路径与权限口径) */
  loader: (query: RemoteOptionQuery) => Promise<RemoteOptionPage<TItem>>;
  /** 当前值(通常是组件的 defineModel) */
  modelValue: Ref<string | undefined>;
  /** 依赖失效清空已选后的回调(组件用于 emit change undefined) */
  onClear?: () => void;
  /** 打开下拉时是否重新取默认数据, 默认 true */
  reloadOnOpen?: boolean;
  /** 外部值回显时的精确查询参数(不传=keyword: value) */
  resolveQuery?: (value: string) => Record<string, any>;
  /** 从选项取业务号(唯一键, 用于匹配与回显) */
  valueOf: (item: TItem) => string | undefined;
}

/**
 * 远程搜索下拉的公共逻辑
 *
 * 收敛 300ms 防抖、请求序号防竞态、403/10403 权限分离、外部值精确回显、
 * 依赖变化清空已选等各选择器逐行重复的部分; 接口路径与权限口径由 loader 注入,
 * 组件只保留选项映射、value 变更与展示模板。
 *
 * 空态按词条 key 返回(不拼接中文), 由组件用 `$t(emptyTextKey)` 渲染, 保持多语种可用。
 */
export function useRemoteOptions<TItem>(config: UseRemoteOptionsConfig<TItem>) {
  const limit = config.limit ?? 20;
  const items = ref<TItem[]>([]);
  const total = ref(0);
  const selected = ref<TItem | undefined>(undefined);
  const loading = ref(false);
  const open = ref(false);
  const loadError = ref<'denied' | 'failed' | null>(null);

  let requestSeq = 0;
  let resolveSeq = 0;

  /** 空态词条 key: 权限不足/无匹配按实体区分, 加载中与加载失败各实体共用 */
  const emptyTextKey = computed(() => {
    if (loading.value) {
      return 'components.query.loading';
    }
    if (loadError.value === 'denied') {
      return `components.query.${config.entityKey}NoPermission`;
    }
    if (loadError.value === 'failed') {
      return 'components.query.loadFailed';
    }
    return `components.query.${config.entityKey}NotFound`;
  });

  /** 拼装请求参数: 公共参数在前, 调用方参数覆盖 */
  function buildQuery(extra?: Record<string, any>) {
    return {
      limit,
      ...config.baseQuery?.(),
      ...extra,
    };
  }

  /** 权限不足(HTTP 403 或业务码 10403)与普通加载失败区分 */
  function isForbiddenError(error: any) {
    const status = error?.response?.status ?? error?.status;
    const code = error?.response?.data?.code ?? error?.data?.code ?? error?.code;
    return status === 403 || String(code) === '403' || String(code) === '10403';
  }

  /** 远程搜索(请求序号防竞态, 后发请求覆盖先发结果) */
  async function load(keyword: string) {
    const seq = ++requestSeq;
    loading.value = true;
    loadError.value = null;
    try {
      const result = await config.loader(buildQuery({ keyword: keyword || undefined }));
      if (seq !== requestSeq) {
        return;
      }
      items.value = result.records ?? [];
      // 后端未返回 total 时退化为当前条数, 截断提示依赖该值判断是否还有更多
      total.value = result.total == null ? items.value.length : Number(result.total);
    } catch (error: any) {
      if (seq !== requestSeq) {
        return;
      }
      items.value = [];
      total.value = 0;
      loadError.value = isForbiddenError(error) ? 'denied' : 'failed';
    } finally {
      if (seq === requestSeq) {
        loading.value = false;
      }
    }
  }

  const debouncedLoad = useDebounceFn((keyword: string) => {
    void load(keyword);
  }, config.debounceMs ?? 300);

  function handleSearch(keyword: string) {
    debouncedLoad(keyword);
  }

  function handleOpenChange(visible: boolean) {
    open.value = visible;
    if (visible && (config.reloadOnOpen ?? true)) {
      // 每次打开重新取默认数据, 保证作用域变化后数据最新
      void load('');
    }
  }

  /** 外部值回显: 按业务号精确解析一次, 查不到或失败回落兜底项(不报错) */
  async function resolve(value?: string) {
    if (!value || config.isStaticValue?.(value)) {
      selected.value = undefined;
      return;
    }
    if (selected.value && config.valueOf(selected.value) === value) {
      return;
    }
    const seq = ++resolveSeq;
    try {
      const query = config.resolveQuery?.(value) ?? { keyword: value };
      const result = await config.loader(buildQuery(query));
      if (seq !== resolveSeq) {
        return;
      }
      selected.value = (result.records ?? []).find((item) => config.valueOf(item) === value) ?? config.fallback?.(value);
    } catch {
      if (seq !== resolveSeq) {
        return;
      }
      selected.value = config.fallback?.(value);
    }
  }

  watch(
    config.modelValue,
    (value) => {
      void resolve(value);
    },
    { immediate: true },
  );

  if (config.dependency) {
    watch(config.dependency, (next) => {
      items.value = [];
      total.value = 0;
      if (selected.value && config.keepSelected && !config.keepSelected(selected.value, next)) {
        selected.value = undefined;
        config.modelValue.value = undefined;
        config.onClear?.();
      }
      if (open.value) {
        void load('');
      }
    });
  }

  return {
    emptyTextKey,
    handleOpenChange,
    handleSearch,
    items,
    loading,
    load,
    loadError,
    open,
    /** 每次加载返回的条数上限(下拉底栏「仅显示前 N 条」用) */
    pageSize: limit,
    resolve,
    selected,
    /** 当前关键字命中的匹配总数 */
    total,
  };
}
