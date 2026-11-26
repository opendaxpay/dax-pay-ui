<script lang="ts" setup>
  import type { AppOptionLoader } from '../app-select';
  import type { MerchantOptionLoader } from '../merchant-select';
  import type { StoreOptionLoader } from '../store-select';
  import type { UserOptionLoader } from '../user-select';
  import type { QueryField } from './query';

  import { ref } from 'vue';

  import { $t } from '@vben/locales';

  import { IconifyIcon } from '@vben-core/icons';

  import QueryItem from './QueryItem.vue';

  withDefaults(
    defineProps<{
      /** 应用选择器数据加载器(type=app 的字段使用) */
      appLoader?: AppOptionLoader;
      /** 默认展开的查询字段数: 栅格一行 4 格(md=6), 3 个字段 + 查询/重置按钮列正好占满一行; 取 4 会把按钮挤到第二行 */
      defaultItemCount?: number;
      defaultItemMd?: number;
      disabledQuery?: boolean;
      fields: QueryField[];
      gutter?: number;
      /** 商户选择器数据加载器(type=merchant 的字段使用) */
      merchantLoader?: MerchantOptionLoader;
      queryParams: Record<string, any>;
      /** 门店选择器数据加载器(type=store 的字段使用) */
      storeLoader?: StoreOptionLoader;
      /** 用户选择器数据加载器(type=user 的字段使用) */
      userLoader?: UserOptionLoader;
    }>(),
    {
      appLoader: undefined,
      defaultItemCount: 3,
      defaultItemMd: 6,
      disabledQuery: false,
      gutter: 10,
      merchantLoader: undefined,
      storeLoader: undefined,
      userLoader: undefined,
    },
  );

  const emits = defineEmits<{
    query: [];
    reset: [];
  }>();

  const toggleSearchStatus = ref(false);

  function query() {
    emits('query');
  }

  function reset() {
    emits('reset');
  }

  function handleToggleSearch() {
    toggleSearchStatus.value = !toggleSearchStatus.value;
  }
</script>

<template>
  <a-form class="page-query">
    <a-row :gutter="[gutter, 8]">
      <QueryItem
        v-for="(field, i) in fields"
        :key="i"
        v-show="i < defaultItemCount! || toggleSearchStatus"
        :app-loader="appLoader"
        :field="field"
        :md="defaultItemMd"
        :merchant-loader="merchantLoader"
        :query-params="queryParams"
        :store-loader="storeLoader"
        :user-loader="userLoader"
        @enter-query="query"
      />
      <a-col :md="defaultItemMd" :sm="24">
        <a-space>
          <!-- 国际化：查询按钮 -->
          <a-button type="primary" :disabled="disabledQuery" @click="query">
            {{ $t('components.query.query') }}
          </a-button>
          <!-- 国际化：重置按钮 -->
          <a-button @click="reset">
            {{ $t('components.query.reset') }}
          </a-button>
        </a-space>
        <!-- 国际化：展开/收起 -->
        <a v-show="fields.length > defaultItemCount!" style="margin-left: 8px" @click="handleToggleSearch">
          {{ toggleSearchStatus ? $t('components.query.collapse') : $t('components.query.expand') }}
          <IconifyIcon v-if="toggleSearchStatus" icon="ant-design:up-outlined" class="inline" />
          <IconifyIcon v-else icon="ant-design:down-outlined" class="inline" />
        </a>
      </a-col>
    </a-row>
  </a-form>
</template>

<style lang="less" scoped></style>
