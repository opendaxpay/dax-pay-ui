<script lang="ts" setup>
  import type { MenuProps } from 'antdv-next';
  import type { VxeTableInstance, VxeToolbarInstance } from 'vxe-table';

  import { computed, onMounted, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { IconifyIcon } from '@vben-core/icons';

  import { useActionColumnWidth } from '@daxpay/ui-biz/hooks/useActionColumnWidth';

  import { type Role, RoleApi } from '#/api/iam/perm/role.api';
  import { BQuery, type QueryField } from '#/components/query';
  import { PermCodes } from '#/constants/perm-codes';
  import { clientCodeColorMap, clientCodeI18nMap } from '#/enums/clientCode';
  import { FormEditType } from '#/enums/formEditType';
  import { useClientOptions } from '#/hooks/useClientOptions';
  import { useDeleteConfirm } from '#/hooks/useDeleteConfirm';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';
  import useTablePage from '#/hooks/useTablePage';

  import RoleEdit from './RoleEdit.vue';
  import RolePermAssign from './RolePermAssign.vue';

  const { message } = useMessage();
  const { openDeleteConfirm } = useDeleteConfirm();
  const { hasPermission } = usePermission();

  // 操作列宽度按界面语言补偿(日/韩/泰/越等操作文案更长, 固定宽度会裁掉按钮)
  const actionColumnWidth = useActionColumnWidth(220);

  const xTable = ref<VxeTableInstance>();
  const xToolbar = ref<VxeToolbarInstance>();
  const roleEdit = ref();
  const rolePermAssign = ref();

  // 查询条件
  const queryForm = ref<Record<string, any>>({});

  // 终端类型选项(主数据, 排除网关端)
  const { options: clientCodeSelectOptions } = useClientOptions(true);

  // 查询字段配置
  const queryFields = computed<QueryField[]>(() => [
    {
      type: 'string',
      field: 'code',
      name: $t('iam.role.code'),
      placeholder: $t('iam.role.inputCode'),
    },
    {
      type: 'list',
      field: 'clientCode',
      name: $t('common.clientType'),
      placeholder: $t('iam.role.selectClientCode'),
      selectList: clientCodeSelectOptions.value,
    },
  ]);

  onMounted(() => {
    xTable.value?.connectToolbar(xToolbar.value as VxeToolbarInstance);
    queryPage();
  });

  /**
   * 查询分页数据
   */
  async function queryPage() {
    const { data } = await RoleApi.page({
      current: pages.current,
      size: pages.size,
      ...queryForm.value,
    });
    pageQueryResHandle(data);
  }

  const { loading, pages, pagination, pageQueryResHandle, handleTableChange } = useTablePage<Role>(queryPage);
  // 保持原有每页 10 条
  pages.size = 10;

  /**
   * 重置查询
   */
  function resetQuery() {
    queryForm.value = {};
    pages.current = 1;
    queryPage();
  }

  /**
   * 新增
   */
  function handleAdd() {
    roleEdit.value.init(undefined, FormEditType.Add);
  }

  /**
   * 编辑
   */
  function handleEdit(row: Role) {
    roleEdit.value.init(row.id!, FormEditType.Edit);
  }

  /**
   * 查看
   */
  function handleView(row: Role) {
    roleEdit.value.init(row.id!, FormEditType.Show);
  }

  /**
   * 分配权限
   */
  function handleAssignPermission(row: Role) {
    rolePermAssign.value.init(row.id);
  }

  /**
   * 角色显示名：优先 i18n 词条，缺词条回退 code
   */
  function getRoleDisplayName(row: Role): string {
    if (!row.i18nKey) {
      return row.code || '';
    }
    const text = $t(row.i18nKey);
    if (!text || text === row.i18nKey) {
      return row.code || row.i18nKey;
    }
    return text;
  }

  /**
   * 删除
   */
  function handleDelete(row: Role) {
    openDeleteConfirm({
      name: getRoleDisplayName(row),
      verificationText: `iam/role/${row.code}`,
      title: $t('iam.role.delete'),
      onConfirm: () =>
        RoleApi.delete(row.id!).then(() => {
          message.success($t('common.deleteSuccess'));
          queryPage();
        }),
    });
  }

  /**
   * 是否展示「更多」菜单（需管理权限）
   */
  function hasMoreActions(): boolean {
    return hasPermission(PermCodes.Iam.Role.MANAGE);
  }

  /**
   * 执行行操作(下拉菜单与单项直出共用同一分发入口)
   */
  function handleActionClick(row: Role, key: string) {
    if (key === 'edit' && !row.internal) {
      handleEdit(row);
    }
    if (key === 'delete' && !row.internal) {
      handleDelete(row);
    }
  }

  /**
   * 更多操作：编辑、删除（低频/危险收纳，避免多语言下操作列溢出）
   */
  function getActionMenu(row: Role): MenuProps {
    const items: NonNullable<MenuProps['items']> = [
      {
        key: 'edit',
        label: $t('common.edit'),
        disabled: !!row.internal,
      },
    ];
    if (!row.internal) {
      items.push(
        { type: 'divider' },
        {
          key: 'delete',
          label: $t('common.delete'),
          danger: true,
        },
      );
    }
    return {
      items,
      onClick: ({ key }: { key: string }) => handleActionClick(row, key),
    };
  }

  /** 菜单叶子项(排除分隔线与空项, 用于单项直出) */
  type MenuLeaf = Exclude<NonNullable<MenuProps['items']>[number], null | { type: 'divider' }>;

  /**
   * 单项操作直出: 菜单只剩一项时不套下拉, 直接渲染按钮(内置角色为禁用的「编辑」)
   */
  function getSingleAction(row: Role): MenuLeaf | null {
    const items = getActionMenu(row).items ?? [];
    const actions = items.filter((item): item is MenuLeaf => !!item && item.type !== 'divider');
    return actions.length === 1 ? (actions[0] ?? null) : null;
  }

  /**
   * 执行单项操作(与下拉菜单共用同一分发入口)
   */
  function runSingleAction(row: Role) {
    const action = getSingleAction(row);
    if (!action?.key) {
      return;
    }
    handleActionClick(row, String(action.key));
  }
</script>

<template>
  <div class="m-3 p-3 bg-background rounded-lg list-page-compact">
    <a-card>
      <BQuery
        :fields="queryFields"
        :query-params="queryForm"
        :default-item-count="3"
        @query="queryPage"
        @reset="resetQuery"
      />
    </a-card>

    <div class="mt-4">
      <a-card>
        <vxe-toolbar ref="xToolbar" custom refresh :refresh-options="{ queryMethod: queryPage }">
          <template #buttons>
            <a-space>
              <!-- 新增 -->
              <a-button v-if="hasPermission(PermCodes.Iam.Role.MANAGE)" type="primary" @click="handleAdd">{{
                $t('common.add')
              }}</a-button>
            </a-space>
          </template>
        </vxe-toolbar>
        <vxe-table ref="xTable" :row-config="{ keyField: 'id' }" :data="pagination.records" :loading="loading">
          <!-- 序号 -->
          <vxe-column type="seq" :title="$t('common.seq')" width="60" align="center" />
          <!-- 角色编码 -->
          <vxe-column field="code" :title="$t('iam.role.code')" :min-width="150" />
          <!-- 角色名称 -->
          <vxe-column field="i18nKey" :title="$t('iam.role.name')" :min-width="150">
            <template #default="{ row }">
              {{ getRoleDisplayName(row) }}
            </template>
          </vxe-column>
          <!-- 终端类型 -->
          <vxe-column field="clientCode" :title="$t('common.clientType')" :min-width="120" align="center">
            <template #default="{ row }">
              <a-tag :color="clientCodeColorMap[row.clientCode] || 'default'">
                {{ $t(clientCodeI18nMap[row.clientCode] || row.clientCode) }}
              </a-tag>
            </template>
          </vxe-column>
          <!-- 内置 -->
          <vxe-column field="internal" :title="$t('iam.role.internal')" :min-width="100" align="center">
            <template #default="{ row }">
              <a-tag v-if="row.internal" color="red">{{ $t('common.yes') }}</a-tag>
              <a-tag v-else color="green">{{ $t('common.no') }}</a-tag>
            </template>
          </vxe-column>
          <!-- 备注 -->
          <vxe-column field="remark" :title="$t('iam.role.remark')" :min-width="150" />
          <!-- 创建时间 -->
          <vxe-column field="createTime" :title="$t('common.createTime')" :min-width="160" formatter="formatDateTime" />
          <!-- 操作：主列查看/分配权限 + 单项直出或更多（编辑/删除），避免多语言文案溢出 -->
          <vxe-column fixed="right" :width="actionColumnWidth" :show-overflow="false" :title="$t('common.operation')">
            <template #default="{ row }">
              <a-space :size="2">
                <template #separator>
                  <a-divider type="vertical" />
                </template>
                <!-- 查看 -->
                <a-button
                  v-if="hasPermission(PermCodes.Iam.Role.VIEW)"
                  type="link"
                  size="small"
                  @click="handleView(row)"
                >
                  {{ $t('common.view') }}
                </a-button>
                <!-- 分配权限（高频操作保留主列） -->
                <a-button
                  v-if="hasPermission(PermCodes.Iam.Role.MANAGE)"
                  type="link"
                  size="small"
                  @click="handleAssignPermission(row)"
                >
                  {{ $t('iam.role.assignPermission') }}
                </a-button>
                <!-- 单项直出, 不套下拉(内置角色仅剩禁用的「编辑」) -->
                <a-button
                  v-if="hasMoreActions() && getSingleAction(row)"
                  type="link"
                  size="small"
                  :danger="!!getSingleAction(row)?.danger"
                  :disabled="!!getSingleAction(row)?.disabled"
                  @click="runSingleAction(row)"
                >
                  {{ getSingleAction(row)?.label }}
                </a-button>
                <!-- 更多：编辑 / 删除 -->
                <a-dropdown v-else-if="hasMoreActions() && getActionMenu(row).items?.length" :menu="getActionMenu(row)">
                  <a-button type="link" size="small">
                    {{ $t('common.more') }}
                    <IconifyIcon icon="ant-design:down-outlined" class="inline" />
                  </a-button>
                </a-dropdown>
              </a-space>
            </template>
          </vxe-column>
        </vxe-table>
        <vxe-pager
          size="medium"
          :loading="loading"
          :current-page="pages.current"
          :page-size="pages.size"
          :total="pagination.total"
          @page-change="handleTableChange"
        />
      </a-card>
    </div>

    <RoleEdit ref="roleEdit" @ok="queryPage" />
    <RolePermAssign ref="rolePermAssign" @ok="queryPage" />
  </div>
</template>
