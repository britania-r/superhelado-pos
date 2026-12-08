// src/features/management/categories/CategoryManagementPage.tsx

import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useCategories, useDeleteCategory } from '../../../hooks/queries';
import type { Category, CategoryType } from '../../../types';
import { getDeleteErrorMessage } from '../../../lib/errors';
import { CATEGORY_TYPE_BADGES, PRODUCT_TYPE_LABELS } from '../../../lib/labels';
import { Modal } from '../../../components/ui/Modal';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { PageHeader } from '../../../components/ui/PageHeader';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Button } from '../../../components/ui/Button';
import { IconButton } from '../../../components/ui/IconButton';
import { Badge } from '../../../components/ui/Badge';
import { SearchableSelect, type SelectOption } from '../../../components/ui/SearchableSelect';
import { CategoryForm } from './components/CategoryForm';
import styles from './CategoryManagementPage.module.css';

const ALL = 'all';
type TypeFilter = CategoryType | typeof ALL;

const TYPE_ORDER: CategoryType[] = ['venta', 'almacen', 'venta_almacen'];

const COLUMNS: DataTableColumn<Category>[] = [
  {
    key: 'name',
    header: 'Nombre',
    width: '60%',
    strong: true,
    mobile: 'title',
    render: (category) => category.name,
  },
  {
    key: 'type',
    header: 'Tipo',
    render: (category) => (
      <Badge tone={CATEGORY_TYPE_BADGES[category.category_type].tone} icon={CATEGORY_TYPE_BADGES[category.category_type].icon}>
        {PRODUCT_TYPE_LABELS[category.category_type]}
      </Badge>
    ),
  },
];

export const CategoryManagementPage = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(null);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>(ALL);

  const { data: categories = [], isLoading, error, refetch } = useCategories();
  const deleteCategory = useDeleteCategory();

  const typeOptions = useMemo<SelectOption<TypeFilter>[]>(
    () => [
      { value: ALL, label: 'Todos los tipos', icon: 'bx-filter-alt' },
      ...TYPE_ORDER.map((type) => {
        const count = categories.filter((category) => category.category_type === type).length;
        return {
          value: type,
          label: PRODUCT_TYPE_LABELS[type],
          description: `${count} ${count === 1 ? 'categoría' : 'categorías'}`,
          icon: CATEGORY_TYPE_BADGES[type].icon,
        };
      }),
    ],
    [categories]
  );

  const filtered = useMemo(
    () => (typeFilter === ALL ? categories : categories.filter((category) => category.category_type === typeFilter)),
    [categories, typeFilter]
  );

  const handleOpenCreateModal = () => {
    setEditingCategory(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (category: Category) => {
    setEditingCategory(category);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingCategory(null);
  };

  const handleCategorySaved = () => {
    handleCloseModal();
    toast.success('Categoría guardada con éxito!');
  };

  const handleConfirmDelete = async () => {
    if (!categoryToDelete) return;
    try {
      await deleteCategory.mutateAsync(categoryToDelete.id);
      toast.success('Categoría eliminada con éxito.');
    } catch (err) {
      toast.error(getDeleteErrorMessage(err, categoryToDelete.name));
    } finally {
      setCategoryToDelete(null);
    }
  };

  const count = categories.length;
  const subtitle = isLoading
    ? 'Cargando…'
    : typeFilter !== ALL
      ? `${filtered.length} de ${count} categorías`
      : `${count} ${count === 1 ? 'categoría registrada' : 'categorías registradas'}`;

  return (
    <div>
      <PageHeader
        title="Categorías"
        subtitle={!error && subtitle}
        actions={
          <Button icon="bx-plus" onClick={handleOpenCreateModal} iconOnlyOnMobile>
            Añadir categoría
          </Button>
        }
      />

      <div className={styles.toolbar}>
        <SearchableSelect
          options={typeOptions}
          value={typeFilter}
          onChange={setTypeFilter}
          searchable={false}
          label="Tipo de categoría"
          className={styles.filter}
        />
      </div>

      {error ? (
        <EmptyState
          tone="danger"
          icon="bx-error-circle"
          title="No se pudieron cargar las categorías"
          description={error.message}
          action={
            <Button variant="secondary" icon="bx-refresh" onClick={() => refetch()}>
              Reintentar
            </Button>
          }
        />
      ) : (
        <DataTable
          caption="Categorías"
          columns={COLUMNS}
          rows={filtered}
          rowKey={(category) => category.id}
          loading={isLoading}
          actions={(category) => (
            <>
              <IconButton
                icon="bx-pencil"
                label={`Editar ${category.name}`}
                tooltip="Editar"
                variant="brand"
                size="sm"
                onClick={() => handleOpenEditModal(category)}
              />
              <IconButton
                icon="bx-trash"
                label={`Eliminar ${category.name}`}
                tooltip="Eliminar"
                variant="danger"
                size="sm"
                onClick={() => setCategoryToDelete(category)}
              />
            </>
          )}
          empty={
            typeFilter !== ALL ? (
              <EmptyState
                icon="bx-search-alt"
                title={`No hay categorías de ${PRODUCT_TYPE_LABELS[typeFilter].toLowerCase()}`}
                description="Crea una o muestra todos los tipos."
                action={
                  <Button variant="secondary" icon="bx-x" onClick={() => setTypeFilter(ALL)}>
                    Ver todas
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon="bx-category"
                title="Aún no hay categorías"
                description="Agrupa tus productos, por ejemplo: helados, bebidas o insumos."
                action={
                  <Button icon="bx-plus" onClick={handleOpenCreateModal}>
                    Añadir categoría
                  </Button>
                }
              />
            )
          }
        />
      )}

      <Modal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        title={editingCategory ? 'Editar categoría' : 'Nueva categoría'}
        description="Agrupa tus productos. El tipo define dónde se puede usar."
        size="sm"
      >
        <CategoryForm
          categoryToEdit={editingCategory}
          onFormSubmit={handleCategorySaved}
          onClose={handleCloseModal}
        />
      </Modal>

      <ConfirmDialog
        isOpen={!!categoryToDelete}
        title="¿Eliminar categoría?"
        message={
          categoryToDelete && (
            <>
              Se eliminará <strong>{categoryToDelete.name}</strong>. Esta acción no se puede deshacer.
            </>
          )
        }
        confirmLabel="Eliminar"
        tone="danger"
        icon="bx-trash"
        loading={deleteCategory.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setCategoryToDelete(null)}
      />
    </div>
  );
};