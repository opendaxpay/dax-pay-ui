<script lang="ts" setup>
  import type { UserOptionItem, UserOptionLoader } from './types';

  import { computed, h, ref, type VNode, watch } from 'vue';

  import { $t } from '@vben/locales';

  import { useDebounceFn } from '@vueuse/core';

  import { EntityOption } from '../entity-option';

  defineOptions({ name: 'UserSelect' });

  const props = withDefaults(
    defineProps<{
      /** 身份域过滤: 空=全部, 其他=等值(admin/agent/merchant) */
      clientCode?: string;
      /** 是否禁用 */
      disabled?: boolean;
      /** 是否包含锁定/封禁用户, 默认 false 仅正常状态 */
      includeDisabled?: boolean;
      /** 数据加载器(由各端注入接口路径与权限口径) */
      loader: UserOptionLoader;
      /** 是否多选(默认单选; 单选 v-model 为用户ID, 多选为用户ID数组) */
      multiple?: boolean;
      /** 输入框占位文案(空则使用组件内置词条) */
      placeholder?: string;
    }>(),
    {
      clientCode: undefined,
      disabled: false,
      includeDisabled: false,
      multiple: false,
      placeholder: '',
    },
  );

  const emit = defineEmits<{
    /** 选中项变更(载荷为完整选项对象; 清空时为 undefined) */
    change: [payload?: UserOptionItem | UserOptionItem[]];
  }>();

  /** 按 id 回填的单批数量上限(控制 URL 长度) */
  const BACKFILL_BATCH_SIZE = 50;
  /** 下拉单页条数 */
  const PAGE_SIZE = 20;

  const modelValue = defineModel<string | string[]>();

  /** 远程搜索返回的用户(当前下拉列表) */
  const items = ref<UserOptionItem[]>([]);
  /** 已知用户缓存(id → 用户), 供选中态标签回显, 不随搜索结果与身份域筛选变化而丢失 */
  const userCache = ref<Map<string, UserOptionItem>>(new Map());
  const loading = ref(false);
  /** 当前关键字命中的匹配总数 */
  const total = ref(0);
  const open = ref(false);
  /** 加载失败原因(权限不足与普通失败分开提示) */
  const loadError = ref<'denied' | 'failed' | null>(null);

  let requestSeq = 0;
  /** 已完成回填请求的用户ID(后端未返回的 id——如已注销——记录后不重复请求) */
  const backfilledIds = new Set<string>();

  /** 受控值(单选回传 ID 字符串, 多选回传 ID 数组; 未绑定时按空处理) */
  const selectedIds = computed<string | string[] | undefined>(() => {
    const value = modelValue.value;
    if (props.multiple) {
      return Array.isArray(value) ? value : value ? [value] : [];
    }
    return Array.isArray(value) ? value[0] : value || undefined;
  });

  /** 受控值统一成 ID 数组(回填与过滤统一处理; 单选的单个 ID 也包装成数组) */
  const selectedIdList = computed<string[]>(() => {
    const value = selectedIds.value;
    if (Array.isArray(value)) {
      return value.filter((id) => !!id);
    }
    return value ? [value] : [];
  });

  /** 输入框占位文案(未显式传入时走词条) */
  const placeholderText = computed(() => props.placeholder || $t('components.query.userSearchPlaceholder'));

  /** 下拉底栏: 展示匹配总数, 超过单页条数时提示只显示前 N 条 */
  function renderPopup(menu: VNode) {
    return h('div', [
      menu,
      total.value > 0
        ? h(
            'div',
            { class: 'user-total' },
            total.value > PAGE_SIZE
              ? $t('components.query.totalCountLimited', { total: total.value, limit: PAGE_SIZE })
              : $t('components.query.totalCount', { total: total.value }),
          )
        : null,
    ]);
  }

  const options = computed(() =>
    items.value.map((item) => ({
      label: item.name || item.account || item.id,
      value: item.id,
      data: item,
    })),
  );

  /**
   * 空态词条 key: 与 useRemoteOptions 的实体命名约定一致
   * (components.query.{loading,loadFailed} 共用, 权限不足/无匹配按 user 实体区分)
   */
  const emptyTextKey = computed(() => {
    if (loading.value) {
      return 'components.query.loading';
    }
    if (loadError.value === 'denied') {
      return 'components.query.userNoPermission';
    }
    if (loadError.value === 'failed') {
      return 'components.query.loadFailed';
    }
    return 'components.query.userNotFound';
  });

  /** 身份域灰签文案(未知编码回显原编码) */
  function clientTagText(clientCode?: string) {
    if (!clientCode) {
      return undefined;
    }
    const keyMap: Record<string, string> = {
      admin: 'components.query.userClientAdmin',
      agent: 'components.query.userClientAgent',
      gateway: 'components.query.userClientGateway',
      merchant: 'components.query.userClientMerchant',
    };
    const key = keyMap[clientCode];
    return key ? $t(key) : clientCode;
  }

  /** 状态灰签文案(仅非 normal 状态展示; 未知状态回显「异常」词条) */
  function statusTagText(status?: string) {
    if (!status || status === 'normal') {
      return undefined;
    }
    const keyMap: Record<string, string> = {
      ban: 'components.query.userStatusBanned',
      lock: 'components.query.userStatusLocked',
    };
    const key = keyMap[status];
    return key ? $t(key) : $t('components.query.userStatusAbnormal');
  }

  /** 写入已知用户缓存 */
  function cacheUsers(list: UserOptionItem[]) {
    list.forEach((item) => {
      if (item?.id) {
        userCache.value.set(item.id, item);
      }
    });
  }

  /** 远程搜索(300ms 防抖 + 请求序号防竞态) */
  async function load(keyword: string) {
    const seq = ++requestSeq;
    loading.value = true;
    loadError.value = null;
    try {
      const result = await props.loader({
        clientCode: props.clientCode,
        includeDisabled: props.includeDisabled,
        keyword: keyword || undefined,
        limit: PAGE_SIZE,
      });
      if (seq !== requestSeq) {
        return;
      }
      items.value = result.records ?? [];
      total.value = result.total == null ? items.value.length : Number(result.total);
      cacheUsers(items.value);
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

  /** 权限不足(HTTP 403 或业务码 10403)与普通加载失败区分 */
  function isForbiddenError(error: any) {
    const status = error?.response?.status ?? error?.status;
    const code = error?.response?.data?.code ?? error?.data?.code ?? error?.code;
    return status === 403 || String(code) === '403' || String(code) === '10403';
  }

  /**
   * 已选值回显: 缓存里没有的 id(如「再次发送」预填)按 id 批量取回
   *
   * 回填响应与作用域无关, 迟到结果照常入缓存, 无需防竞态;
   * 权限不足属确定性失败不再重试, 其它失败解除登记, 留待已选值变化或下拉打开时重试。
   */
  async function syncSelected() {
    const missing = selectedIdList.value.filter((id) => !userCache.value.has(id) && !backfilledIds.has(id));
    if (missing.length === 0) {
      return;
    }
    // 先登记再请求: 同一批 id 的并发触发只发一次
    missing.forEach((id) => backfilledIds.add(id));
    const batches: string[][] = [];
    for (let index = 0; index < missing.length; index += BACKFILL_BATCH_SIZE) {
      batches.push(missing.slice(index, index + BACKFILL_BATCH_SIZE));
    }
    await Promise.all(
      batches.map(async (batch) => {
        try {
          const result = await props.loader({ ids: batch.join(',') });
          cacheUsers(result.records ?? []);
        } catch (error: any) {
          if (!isForbiddenError(error)) {
            batch.forEach((id) => backfilledIds.delete(id));
          }
        }
      }),
    );
  }

  const debouncedLoad = useDebounceFn((keyword: string) => {
    void load(keyword);
  }, 300);

  function handleSearch(keyword: string) {
    debouncedLoad(keyword);
  }

  function handleOpenChange(visible: boolean) {
    open.value = visible;
    if (visible) {
      // 每次打开重新取默认 20 条, 保证身份域等作用域变化后数据最新
      void load('');
      // 回填失败过的已选 id 借打开时机重试
      void syncSelected();
    }
  }

  watch(
    modelValue,
    () => {
      void syncSelected();
    },
    { immediate: true },
  );

  // 身份域作用域变化: 清空下拉缓存, 打开状态下重取; 已选标签回显依赖用户缓存, 不受影响
  watch(
    () => props.clientCode,
    () => {
      items.value = [];
      if (open.value) {
        void load('');
      }
    },
  );

  /**
   * 多选回传原始 id 数组(始终以新数组回写, 不就地修改父级数组); 单选回传 id 字符串
   *
   * 清空统一回写 undefined 并 emit change(undefined), 与其它选择器口径一致。
   */
  function handleChange(value: unknown) {
    if (!props.multiple) {
      const id = typeof value === 'string' && value ? value : undefined;
      modelValue.value = id;
      emit('change', id ? userCache.value.get(id) : undefined);
      return;
    }
    const ids = Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string' && !!id) : [];
    modelValue.value = ids.length > 0 ? ids : undefined;
    if (ids.length === 0) {
      emit('change', undefined);
      return;
    }
    emit(
      'change',
      ids.map((id) => userCache.value.get(id)).filter((item): item is UserOptionItem => !!item),
    );
  }

  /**
   * 下拉项视图
   *
   * antdv-next 的 optionRender 插槽参数是扁平选项 { label, value, data: 原始选项 },
   * 用户数据在 option.data.data, 这里兼容扁平项与原始选项两种形态。
   */
  function optionView(option: any) {
    const raw = option?.data;
    const item = (raw?.data ?? raw) as undefined | UserOptionItem;
    if (!item?.id) {
      return undefined;
    }
    return {
      account: item.account,
      clientTag: clientTagText(item.clientCode),
      name: item.name || item.account || item.id,
      statusTag: statusTagText(item.status),
    };
  }

  /**
   * 选中态标签视图
   *
   * antdv-next 下 labelRender 对每个已选项调用(入参为 { label, value }; 多选逐个已选项, 单选即当前值),
   * 未解析的 id(回填中/后端未返回)回显裸 id。
   */
  function labelView(value: unknown) {
    const item = userCache.value.get(String(value ?? ''));
    return item ? { account: item.account, name: item.name || item.account || item.id } : undefined;
  }
</script>

<template>
  <a-select
    :value="selectedIds"
    :disabled="disabled"
    :filter-option="false"
    :loading="loading"
    :options="options"
    :placeholder="placeholderText"
    :popup-match-select-width="false"
    :popup-render="renderPopup"
    :styles="{ popup: { root: { maxWidth: 'calc(100vw - 32px)', minWidth: '460px' } } }"
    allow-clear
    :mode="multiple ? 'multiple' : undefined"
    show-search
    @change="handleChange"
    @dropdown-visible-change="handleOpenChange"
    @search="handleSearch"
  >
    <!-- 下拉项: 身份域灰签 + 用户名称 + 状态灰签 + 登录账号 -->
    <template #optionRender="{ option }">
      <EntityOption
        v-if="optionView(option)"
        :name="optionView(option)!.name"
        :no="optionView(option)!.account"
        :tag="optionView(option)!.statusTag"
      >
        <template #prefix>
          <span class="user-option__client">{{ optionView(option)!.clientTag }}</span>
        </template>
      </EntityOption>
    </template>
    <template #labelRender="{ value }">
      <EntityOption
        v-if="labelView(value)"
        :name="labelView(value)!.name"
        :no="labelView(value)!.account"
        inline
      />
      <span v-else class="user-label__id">{{ value }}</span>
    </template>
    <template #notFoundContent>
      <div class="user-empty">{{ $t(emptyTextKey) }}</div>
    </template>
  </a-select>
</template>

<style scoped>
  .user-option__client {
    flex: none;
    height: 18px;
    padding: 0 5px;
    font-size: 11px;
    line-height: 18px;
    color: #6b7280;
    white-space: nowrap;
    background: #f2f3f5;
    border-radius: 4px;
  }

  .user-label__id {
    display: inline-block;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    color: hsl(var(--muted-foreground));
    white-space: nowrap;
  }

  .user-total {
    padding: 6px 12px;
    font-size: 12px;
    color: hsl(var(--muted-foreground));
    border-top: 1px solid hsl(var(--border));
  }

  .user-empty {
    padding: 8px 0;
    font-size: 12px;
    color: hsl(var(--muted-foreground));
    text-align: center;
  }
</style>
