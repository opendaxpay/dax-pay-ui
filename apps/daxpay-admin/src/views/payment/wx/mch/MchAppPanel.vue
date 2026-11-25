<script lang="ts" setup>
  import { computed, onMounted, ref, watch } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { IconifyIcon } from '@vben-core/icons';

  import { MerchantSelect } from '@daxpay/ui-biz/components/merchant-select';
  import { ResourceAddCard, ResourceCardGrid } from '@daxpay/ui-biz/components/resource-card';
  import { useOwnRouteQuery } from '@daxpay/ui-biz/hooks/useOwnRouteQuery';

  import { merchantOptionLoader } from '#/api/payment/merchant/merchant.api';
  import { type WxMchApp, WxMchAppApi } from '#/api/payment/wx/mch-app.api';
  import { PermCodes } from '#/constants/perm-codes';
  import { useDeleteConfirm } from '#/hooks/useDeleteConfirm';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';

  import MchAppCard from './MchAppCard.vue';
  import MchAppEdit from './MchAppEdit.vue';

  defineOptions({ name: 'MchAppPanel' });

  const props = defineProps<{
    /** 路由透传的初始商户号 */
    initialMchNo?: string;
  }>();

  /** 所属 Hub 菜单路由(与 WxAppHub 同路径, 单页签) */
  const HUB_PATH = '/payment/wx/app';

  const router = useRouter();
  // 本页签的路由参数: 仅本页签激活时有值(缓存态为 undefined, 防把别的页面的 query 抄进来)
  const ownQuery = useOwnRouteQuery(HUB_PATH);
  const { hasPermission } = usePermission();
  const { message } = useMessage();
  const { openDeleteConfirm } = useDeleteConfirm();

  const loading = ref(false);
  const selectedMchNo = ref('');
  const filterText = ref('');
  const appList = ref<WxMchApp[]>([]);
  const editRef = ref<InstanceType<typeof MchAppEdit>>();

  const canAdd = computed(() => hasPermission(PermCodes.Payment.Wx.MchApp.MANAGE));

  /** 本地过滤后的应用列表 */
  const filteredAppList = computed(() => {
    const keyword = filterText.value.trim().toLowerCase();
    if (!keyword) {
      return appList.value;
    }
    return appList.value.filter((app) => {
      const name = (app.appName || '').toLowerCase();
      const appId = (app.wxAppId || '').toLowerCase();
      return name.includes(keyword) || appId.includes(keyword);
    });
  });

  function loadAppList() {
    if (!selectedMchNo.value) {
      appList.value = [];
      return;
    }
    loading.value = true;
    WxMchAppApi.listByMchNo(selectedMchNo.value)
      .then(({ data }) => {
        appList.value = data || [];
      })
      .finally(() => {
        loading.value = false;
      });
  }

  /** 同步商户号到本页路由 query，便于旧页跳转带回 */
  function syncMchNoQuery(mchNo: string) {
    const current = ownQuery.value;
    // 本页签未激活时不回写(避免把别的页面的 query 抄进来)
    if (!current) {
      return;
    }
    // 显式 Record 类型，允许动态写入 mchNo 字段; Hub 单页签下页内换商户允许回写(不裂页签)
    const nextQuery: Record<string, any> = { ...current, tab: 'merchant' as const };
    if (mchNo) {
      nextQuery.mchNo = mchNo;
    } else {
      delete nextQuery.mchNo;
    }
    // 值未变不重复导航(避免回写触发 Hub 重算预填后再引起一轮重查)
    if ((current.mchNo ?? '') === (nextQuery.mchNo ?? '')) {
      return;
    }
    router.replace({ path: HUB_PATH, query: nextQuery });
  }

  function handleMchChange() {
    filterText.value = '';
    syncMchNoQuery(selectedMchNo.value);
    loadAppList();
  }

  function handleAdd() {
    if (!selectedMchNo.value) {
      return;
    }
    editRef.value?.show(selectedMchNo.value);
  }

  function handleDelete(record: WxMchApp) {
    openDeleteConfirm({
      name: record.appName || record.wxAppId || '',
      verificationText: record.wxAppId || '',
      title: $t('payment.wx.app.delete'),
      onConfirm: () =>
        WxMchAppApi.delete(record.id!).then(() => {
          message.success($t('payment.wx.app.deleteSuccess'));
          loadAppList();
        }),
    });
  }

  function handleEdit(record: WxMchApp) {
    editRef.value?.showEdit(selectedMchNo.value, record);
  }

  watch(
    () => props.initialMchNo,
    (mchNo) => {
      if (mchNo && mchNo !== selectedMchNo.value) {
        selectedMchNo.value = mchNo;
        loadAppList();
      }
    },
  );

  onMounted(() => {
    if (props.initialMchNo) {
      selectedMchNo.value = props.initialMchNo;
      loadAppList();
    }
  });
</script>

<template>
  <div>
    <!-- 商户选择 + 名称/AppId 过滤：强制同一行；宽度加在 wrapper，避免 antd 默认 width:100% 撑破 -->
    <div class="mb-4 flex items-center gap-3">
      <div class="w-64 shrink-0">
        <MerchantSelect
          v-model="selectedMchNo"
          :loader="merchantOptionLoader"
          class="w-full"
          :placeholder="$t('payment.wx.app.selectMerchantPlaceholder')"
          @change="handleMchChange"
        />
      </div>
      <div class="w-56 shrink-0">
        <a-input
          v-model:value="filterText"
          allow-clear
          class="w-full"
          :disabled="!selectedMchNo"
          :placeholder="$t('payment.wx.app.filterPlaceholder')"
        >
          <template #prefix>
            <IconifyIcon icon="ant-design:search-outlined" class="text-muted-foreground" />
          </template>
        </a-input>
      </div>
    </div>

    <a-empty v-if="!selectedMchNo" class="py-12" :description="$t('payment.wx.app.selectMerchant')" />

    <a-spin v-else :spinning="loading">
      <a-empty
        v-if="!loading && filteredAppList.length === 0 && !canAdd"
        class="py-12"
        :description="$t('payment.wx.app.emptyAppList')"
      />
      <ResourceCardGrid v-else>
        <MchAppCard
          v-for="app in filteredAppList"
          :key="app.id ?? app.wxAppId"
          :record="app"
          @edit="handleEdit(app)"
          @delete="handleDelete(app)"
        />

        <!-- 召唤卡: 有新增权限时展示 -->
        <template v-if="canAdd" #add>
          <ResourceAddCard :text="$t('payment.wx.app.addApp')" @click="handleAdd" />
        </template>
      </ResourceCardGrid>
    </a-spin>

    <MchAppEdit ref="editRef" @ok="loadAppList" />
  </div>
</template>
