import React from 'react';
import { productTypePath } from '../../../../utils/catalog';

// One category's product types in the desktop mega menu, under its labels
// ("Elite", "Regular") when it has any (sections from useMenu).
const ListListComponent = ({ category, ListStyle }) => {
    const xtraClass = 'opacity-80 text-sm';

    return (
        <div className="space-y-3">
            {category.sections.map((section) => (
                <React.Fragment key={section.label ?? 'all'}>
                    {section.label && <p className="text-sm underline">{section.label}</p>}
                    {section.types.map((type) => (
                        <ListStyle
                            key={type.id}
                            goto={productTypePath(type)}
                            pageName={type.name}
                            extraClass={xtraClass}
                        />
                    ))}
                </React.Fragment>
            ))}
        </div>
    );
};

export default ListListComponent;
