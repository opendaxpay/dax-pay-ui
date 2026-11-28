<script lang="ts" setup>
  import type { AllocReceiverOptionItem, AllocReceiverOptionLoader } from './types';

  import { computed, h, ref, type VNode, watch } from 'vue';

  import { $t } from '@vben/locales';

  import { useDebounceFn } from '@vueuse/core';

  import { EntityOption } from '../entity-option';

  defineOptions({ name: 'AllocReceiverSelect' });

  /**
   * 分账接收方选择器(只列该通道商户下已报备的接收方)
   *
   * 接口与权限口径由各端 loader 注入; 选中后由调用方回填接收方类型/账号/姓名,
   * 清空后回到未选状态。产品未解析时不发请求, 下拉内提示产品缺失。
   */
  const props = withDefaults(
    defineProps<{
      /** 原支付订单的通道商户号(空=不发请求) */
      channelMchNo?: string;
      /** 是否禁用 */
      disabled?: boolean;
      /** 数据加载器(由各端注入接口路径) */
      loader: AllocReceiverOptionLoader;
      /** 所属商户号(运营端代发必传) */
      mchNo?: string;
      /** 输入框占位文案(空则使用组件内置词条) */
      placeholder?: string;
      /** 支付产品编码(前端据此分派接收方端点) */
      product?: string;
    }>(),
    {
      channelMchNo: undefined,
      disabled: false,
      mchNo: undefined,
      placeholder: '',
      product: undefined,
    },
  );

  const emit = defineEmits<{
    change: [item?: AllocReceiverOptionItem];
  }>();

  const modelValue = defineModel<string | undefined>();

  /** 单次加载条数上限(下拉底栏「仅显示前 N 条」用) */
  const PAGE_SIZE = 20;

  const items = ref<AllocReceiverOptionItem[]>([]);
  const total = ref(0);
  const loading = ref(false);
  const loadError = ref<'denied' | 'failed' | null>(null);
  /** 已选接收方(用于收起态回显, 不依赖当前搜索结果) */
  const selected = ref<AllocReceiverOptionItem>();

  let requestSeq = 0;
  let resolveSeq = 0;

  /** 输入框占位文案(未显式传入时走词条) */
  const placeholderText = computed(
    () => props.placeholder || $t('payment.allocGroup.select.receiverPlaceholder'),
  );

  /** 空态文案: 加载中/权限不足/加载失败/无匹配分开提示 */
  const emptyText = computed(() => {
    if (loading.value) {
      return $t('payment.allocGroup.select.receiverLoading');
    }
    if (loadError.value === 'denied') {
      return $t('payment.allocGroup.select.receiverNoPermission');
    }
    if (loadError.value === 'failed') {
      return $t('payment.allocGroup.select.receiverLoadFailed');
    }
    return $t('payment.allocGroup.select.receiverNotFound');
  });

  /** 选项主文案: 姓名优先, 其次账号 */
  function optionName(item?: AllocReceiverOptionItem): string {
    return item?.receiverName || item?.receiverAccount || item?.id || '-';
  }

  /** 接收方类型展示名 */
  function typeText(type?: string): string {
    return type ? $t(`payment.allocGroup.receiverType.${type}`) : '';
  }

  /** 权限不足(HTTP 403 或业务码 10403)与普通加载失败区分 */
  function isForbiddenError(error: any) {
    const status = error?.response?.status ?? error?.status;
    const code = error?.response?.data?.code ?? error?.data?.code ?? error?.code;
    return status === 403 || String(code) === '403' || String(code) === '10403';
  }

  /** 远程搜索(300ms 防抖 + 请求序号防竞态) */
  async function load(keyword: string) {
    // 产品/通道商户缺失时接收方端点无法分派, 直接空列表
    if (!props.product || !props.channelMchNo) {
      items.value = [];
      total.value = 0;
      loadError.value = null;
      return;
    }
    const seq = ++requestSeq;
    loading.value = true;
    loadError.value = null;
    try {
      const result = await props.loader({
        channelMchNo: props.channelMchNo,
        keyword: keyword || undefined,
        limit: PAGE_SIZE,
        mchNo: props.mchNo,
        product: props.product,
      });
      if (seq !== requestSeq) {
        return;
      }
      // 后端 options 端点返回命中集合(不分页), 前端按单页上限截取并保留总数用于底栏提示
      const records = result.records ?? [];
      items.value = records.slice(0, PAGE_SIZE);
      total.value = records.length;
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
  }, 300);

  function handleSearch(keyword: string) {
    debouncedLoad(keyword);
  }

  function handleOpenChange(visible: boolean) {
    if (visible) {
      // 每次打开重新取默认数据, 保证报备状态最新
      void load('');
    }
  }

  /** 外部值回显: 按接收方主键精确解析一次, 查不到回落兜底项(不报错) */
  async function resolve(value?: string) {
    if (!value) {
      selected.value = undefined;
      return;
    }
    if (selected.value?.id === value) {
      return;
    }
    if (!props.product || !props.channelMchNo) {
      selected.value = { id: value };
      return;
    }
    const seq = ++resolveSeq;
    try {
      const result = await props.loader({
        channelMchNo: props.channelMchNo,
        keyword: value,
        limit: PAGE_SIZE,
        mchNo: props.mchNo,
        product: props.product,
      });
      if (seq !== resolveSeq) {
        return;
      }
      selected.value = (result.records ?? []).find((item) => item.id === value) ?? { id: value };
    } catch {
      if (seq !== resolveSeq) {
        return;
      }
      selected.value = { id: value };
    }
  }

  // 通道商户/产品/商户变化后旧候选失效, 清空已选避免串数据
  watch(
    () => `${props.product ?? ''}|${props.channelMchNo ?? ''}|${props.mchNo ?? ''}`,
    () => {
      items.value = [];
      total.value = 0;
      loadError.value = null;
      if (selected.value) {
        selected.value = undefined;
        modelValue.value = undefined;
        emit('change', undefined);
      }
    },
  );

  watch(
    modelValue,
    (value) => {
      void resolve(value);
    },
    { immediate: true },
  );

  function handleChange(value: unknown) {
    const next = typeof value === 'string' && value ? value : undefined;
    if (!next) {
      selected.value = undefined;
      modelValue.value = undefined;
      emit('change', undefined);
      return;
    }
    const item = items.value.find((option) => option.id === next) ?? selected.value;
    selected.value = item;
    modelValue.value = next;
    emit('change', item);
  }

  /** 下拉底栏: 展示匹配总数, 超过单页条数时提示只显示前 N 条 */
  function renderPopup(menu: VNode) {
    return h('div', [
      menu,
      total.value > 0
        ? h(
            'div',
            { class: 'alloc-receiver-total' },
            total.value > PAGE_SIZE
              ? $t('payment.allocGroup.select.receiverTotalLimited', {
                  total: total.value,
                  limit: PAGE_SIZE,
                })
              : $t('payment.allocGroup.select.receiverTotal', { total: total.value }),
          )
        : null,
    ]);
  }

  const options = computed(() =>
    items.value.map((item) => ({
      label: optionName(item),
      value: item.id ?? item.receiverAccount ?? '',
      data: item,
    })),
  );

  /**
   * 下拉项视图
   *
   * antdv-next 的 optionRender 插槽参数是扁平选项 { label, value, data: 原始选项 },
   * 接收方数据在 option.data.data, 这里兼容扁平项与原始选项两种形态。
   */
  function optionView(option: any) {
    const raw = option?.data;
    const item = (raw?.data ?? raw) as AllocReceiverOptionItem | undefined;
    if (!item?.id && !item?.receiverAccount) {
      return undefined;
    }
    return {
      name: optionName(item),
      tag: typeText(item.receiverType),
      no: item.receiverAccount,
    };
  }
</script>

<template>
  <a-select
    :value="modelValue"
    :disabled="disabled"
    :filter-option="false"
    :loading="loading"
    :options="options"
    :placeholder="placeholderText"
    :popup-match-select-width="false"
    :popup-render="renderPopup"
    :styles="{ popup: { root: { maxWidth: 'calc(100vw - 32px)', minWidth: '460px' } } }"
    allow-clear
    show-search
    @change="handleChange"
    @dropdown-visible-change="handleOpenChange"
    @search="handleSearch"
  >
    <!-- 下拉项: 接收方名称 + 接收方类型 + 接收方账号 -->
    <template #optionRender="{ option }">
      <EntityOption
        v-if="optionView(option)"
        :name="optionView(option)!.name"
        :tag="optionView(option)!.tag"
        :no="optionView(option)!.no"
      />
      <div v-else class="alloc-receiver-option--plain">{{ option.label }}</div>
    </template>
    <template #labelRender>
      <EntityOption
        v-if="selected"
        :name="optionName(selected)"
        :tag="typeText(selected.receiverType)"
        :no="selected.receiverAccount"
        inline
      />
      <span v-else-if="modelValue" class="alloc-receiver-label__no">{{ modelValue }}</span>
    </template>
    <template #notFoundContent>
      <div class="alloc-receiver-empty">{{ emptyText }}</div>
    </template>
  </a-select>
</template>

<style scoped>
  .alloc-receiver-option--plain {
    font-size: 13.5px;
    color: hsl(var(--foreground));
  }

  .alloc-receiver-label__no {
    flex: none;
    font-size: 12px;
    color: hsl(var(--muted-foreground));
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .alloc-receiver-total {
    padding: 6px 12px;
    font-size: 12px;
    color: hsl(var(--muted-foreground));
    border-top: 1px solid hsl(var(--border));
  }

  .alloc-receiver-empty {
    padding: 8px 0;
    font-size: 12px;
    color: hsl(var(--muted-foreground));
    text-align: center;
  }
</style>
