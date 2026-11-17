<script lang="ts" setup>
  import { onMounted, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { MerchantApi } from '#/api/payment/merchant/merchant.api';

  const props = withDefaults(
    defineProps<{
      /** 是否禁用 */
      disabled?: boolean;
    }>(),
    {
      disabled: false,
    },
  );

  const modelValue = defineModel<string>();

  const loading = ref(false);

  // 远程联想选项(仅拉前 20 条)
  const options = ref<Array<{ label: string; value: string }>>([]);

  /**
   * 远程搜索商户(按商户名称模糊, 仅拉前 20 条做联想)
   */
  function loadOptions(keyword?: string) {
    loading.value = true;
    MerchantApi.page({
      current: 1,
      size: 20,
      mchName: keyword || undefined,
    })
      .then(({ data }) => {
        options.value = (data?.records || [])
          .map((item) => ({
            label: `${item.mchName || '-'}（${item.mchNo || '-'}）`,
            value: item.mchNo || '',
          }))
          .filter((item) => item.value);
      })
      .finally(() => {
        loading.value = false;
      });
  }

  onMounted(() => {
    loadOptions();
  });
</script>

<template>
  <a-select
    v-model:value="modelValue"
    :disabled="props.disabled"
    :filter-option="false"
    :loading="loading"
    :options="options"
    :placeholder="$t('system.notify.message.inputMch')"
    allow-clear
    show-search
    @search="loadOptions"
  />
</template>
