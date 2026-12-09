import Link from 'next/link';
import React, { useState } from 'react';
import { MdOutlineKeyboardArrowDown } from 'react-icons/md';
import ListListComponent from './components/ListListComponent';

// One top-row entry of the desktop menu (data from Hooks/useMenu.js):
// either a menu group (`group`: its series, each opening its own list) or a
// series (`series`: its categories with their product types). A series
// inside a group shows no picture.
const ListComponent = ({ series, group, ListStyle, isSide = false, inGroup = false }) => {
  const [imageUrl, setImageUrl] = useState(series?.filename || '');

  const List = ({ children, parentClass, parentName, href }) => {
    const [openUl, setOpenUl] = useState(false);

    const handleOpenUl = (e) => {
      e.preventDefault();
      setOpenUl((v) => !v);
    };

    // Desktop menus (the groups included) open on hover via .ulClass in
    // navStyle.css; clicking the name opens the full listing.
    return (
      <div className={`${!isSide && parentClass}`}>
        {!isSide ? (
          <Link href={href} className="group">
            <span className={`hover:opacity-70 transition-opacity flex gap-1 items-center`}>
              {parentName}
              <MdOutlineKeyboardArrowDown></MdOutlineKeyboardArrowDown>
            </span>
          </Link>
        ) : (
          <span
            onClick={handleOpenUl}
            className="hover:opacity-70 transition-opacity flex gap-1 items-center cursor-pointer"
          >
            {parentName}
            <MdOutlineKeyboardArrowDown></MdOutlineKeyboardArrowDown>
          </span>
        )}

        <ul
          data-theme="light"
          className={`${
            isSide
              ? openUl
                ? 'block relative transition-all duration-300 opacity-100 rounded-lg'
                : 'block opacity-0 absolute -z-40'
              : 'hidden w-full left-0 justify-around'
          } ${
            isSide
              ? 'gap-10 p-5 border-white border-2 shadow shadow-black'
              : 'z-30 gap-10 px-10 py-8 border-t border-gray-200 shadow-2xl text-base font-medium normal-case tracking-normal'
          } bg-base-100 absolute`}
        >
          {children}
        </ul>
      </div>
    );
  };

  const item = group || series;

  return (
    <div className="">
      <List
        parentClass={isSide ? 'ulDrawerClass' : 'ulClass'}
        parentName={item.name}
        href={`/categories/${item.slug}`}
      >
        {group ? (
          group.series.map((s) => (
            <ul key={s.id}>
              <ListComponent isSide={isSide} series={s} inGroup ListStyle={ListStyle}></ListComponent>
            </ul>
          ))
        ) : (
          <>
            {series.filename && !inGroup && (
              <ul>
                <img
                  className={`hidden w-64 ${isSide ? 'hidden' : ' lg:flex'}`}
                  src={`${imageUrl}` || '/placeholder.jpg'}
                  alt={series.name}
                  onError={() => setImageUrl('/placeholder.jpg')}
                />
              </ul>
            )}
            {series.categories.map((category) => (
              <ul key={category.id}>
                <span className="flex gap-1 items-center pb-3 text-lg font-bold"> {category.name} </span>
                <ListListComponent ListStyle={ListStyle} category={category}></ListListComponent>
              </ul>
            ))}
          </>
        )}
      </List>
    </div>
  );
};

export default ListComponent;
