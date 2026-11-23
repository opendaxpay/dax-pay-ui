<script lang="ts" setup>
  import type { MerchantOptionItem, MerchantOptionLoader } from './types';

  import { computed, ref, watch } from 'vue';

  import { $t } from '@vben/locales';

  import { useDebounceFn } from '@vueuse/core';

  import { EntityOption } from '../entity-option';

  defineOptions({ name: 'MerchantSelect' });

  /** 商户远程搜索选择器 props */
  const props = withDefaults(
    defineProps<{
      /** 是否禁用 */
      disabled?: boolean;
      /** 额外静态选项(如「未绑定商户」哨兵), 不参与远程搜索 */
      extraOptions?: Array<{ label: string; value: string }>;
      /** 是否包含停用商户, 查询场景默认 true */
      includeDisabled?: boolean;
      /** 数据加载器(由各端注入接口路径与权限口径) */
      loader: MerchantOptionLoader;
      /** 输入框占位文案(空则使用组件内置文案) */
      placeholder?: string;
    }>(),
    {
      disabled: false,
      extraOptions: () => [],
      includeDisabled: true,
      placeholder: '',
    },
  );

  const emit = defineEmits<{
    change: [item?: MerchantOptionItem];
  }>();

  const modelValue = defineModel<string | undefined>();

  /** 远程搜索返回的商户 */
  const items = ref<MerchantOptionItem[]>([]);
  const loading = ref(false);
  /** 加载失败原因(权限不足与普通失败分开提示) */
  const loadError = ref<'denied' | 'failed' | null>(null);
  /** 已选商户(用于收起态回显, 不依赖当前搜索结果) */
  const selected = ref<MerchantOptionItem>();

  let requestSeq = 0;
  let resolveSeq = 0;

  /** 已选中的额外静态选项 */
  const selectedExtra = computed(() =>
    props.extraOptions.find((option) => option.value === modelValue.value),
  );

  /** 输入框占位文案(未显式传入时走词条) */
  const placeholderText = computed(
    () => props.placeholder || $t('components.query.merchantSearchPlaceholder'),
  );

  /** 空态文案: 加载中/权限不足/加载失败/无匹配分开提示 */
  const emptyText = computed(() => {
    if (loading.value) {
      return $t('components.query.merchantLoading');
    }
    if (loadError.value === 'denied') {
      return $t('components.query.merchantNoPermission');
    }
    if (loadError.value === 'failed') {
      return $t('components.query.merchantLoadFailed');
    }
    return $t('components.query.merchantNotFound');
  });

  const options = computed(() => [
    ...props.extraOptions.map((option) => ({
      label: option.label,
      value: option.value,
      data: undefined as MerchantOptionItem | undefined,
    })),
    ...items.value.map((item) => ({
      label: item.mchShortName || item.mchName || item.mchNo,
      value: item.mchNo,
      data: item,
    })),
  ]);

  /** 远程搜索(300ms 防抖 + 请求序号防竞态) */
  async function load(keyword: string) {
    const seq = ++requestSeq;
    loading.value = true;
    loadError.value = null;
    try {
      const result = await props.loader({
        includeDisabled: props.includeDisabled,
        keyword: keyword || undefined,
        limit: 20,
      });
      if (seq !== requestSeq) {
        return;
      }
      items.value = result.records ?? [];
    } catch (error: any) {
      if (seq !== requestSeq) {
        return;
      }
      items.value = [];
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

  const debouncedLoad = useDebounceFn((keyword: string) => {
    load(keyword);
  }, 300);

  function handleSearch(keyword: string) {
    debouncedLoad(keyword);
  }

  function handleOpenChange(visible: boolean) {
    if (visible) {
      /** 每次打开重新取默认 20 条, 保证数据最新 */
      load('');
    }
  }

  /** 外部值回显: 按商户号精确解析一次, 停用商户也允许解析 */
  async function resolve(value?: string) {
    if (!value || props.extraOptions.some((option) => option.value === value)) {
      selected.value = undefined;
      return;
    }
    if (selected.value?.mchNo === value) {
      return;
    }
    const seq = ++resolveSeq;
    try {
      const result = await props.loader({
        includeDisabled: true,
        keyword: value,
        limit: 20,
      });
      if (seq !== resolveSeq) {
        return;
      }
      selected.value =
        result.records.find((item) => item.mchNo === value) ?? {
          mchName: value,
          mchNo: value,
          mchShortName: value,
          status: 'enable',
        };
    } catch {
      if (seq !== resolveSeq) {
        return;
      }
      selected.value = {
        mchName: value,
        mchNo: value,
        mchShortName: value,
        status: 'enable',
      };
    }
  }

  watch(
    modelValue,
    (value) => {
      void resolve(value);
    },
    { immediate: true },
  );

  function handleChange(value: unknown) {
    const mchNo = typeof value === 'string' && value ? value : undefined;
    if (!mchNo) {
      selected.value = undefined;
      modelValue.value = undefined;
      emit('change', undefined);
      return;
    }
    if (props.extraOptions.some((option) => option.value === mchNo)) {
      selected.value = undefined;
      modelValue.value = mchNo;
      emit('change', undefined);
      return;
    }
    const item = items.value.find((option) => option.mchNo === mchNo) ?? selected.value;
    selected.value = item;
    modelValue.value = mchNo;
    emit('change', item);
  }

  /**
   * 下拉项视图(extraOptions 的 data 为空, 走纯文本)
   *
   * antdv-next 的 optionRender 插槽参数是扁平选项 { label, value, data: 原始选项 },
   * 商户数据在 option.data.data, 这里兼容扁平项与原始选项两种形态。
   */
  function optionView(option: any) {
    const raw = option?.data;
    const item = (raw?.data ?? raw) as MerchantOptionItem | undefined;
    if (!item?.mchNo) {
      return undefined;
    }
    return {
      disabled: item.status === 'disabled',
      mchName: item.mchName || item.mchNo,
      mchNo: item.mchNo,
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
    :styles="{ popup: { root: { maxWidth: 'calc(100vw - 32px)', minWidth: '460px' } } }"
    allow-clear
    show-search
    @change="handleChange"
    @dropdown-visible-change="handleOpenChange"
    @search="handleSearch"
  >
    <!-- 下拉项: 商户全称 + 停用标记 + 商户号 -->
    <template #optionRender="{ option }">
      <EntityOption
        v-if="optionView(option)"
        :name="optionView(option)!.mchName"
        :tag="optionView(option)!.disabled ? $t('components.query.merchantDisabled') : undefined"
        :no="optionView(option)!.mchNo"
      />
      <EntityOption v-else :name="option.label" />
    </template>
    <!-- 选中态: 商户简称 + 停用标记 + 商户号 -->
    <template #labelRender>
      <EntityOption
        v-if="selected"
        :name="selected.mchShortName || selected.mchName"
        :tag="selected.status === 'disabled' ? $t('components.query.merchantDisabled') : undefined"
        :no="selected.mchNo"
        inline
      />
      <EntityOption v-else-if="selectedExtra" :name="selectedExtra.label" inline />
      <EntityOption v-else-if="modelValue" :no="modelValue" inline />
    </template>
    <template #notFoundContent>
      <div class="merchant-empty">{{ emptyText }}</div>
    </template>
  </a-select>
</template>

<style scoped>
  .merchant-empty {
    padding: 8px 0;
    font-size: 12px;
    color: hsl(var(--muted-foreground));
    text-align: center;
  }
</style>
