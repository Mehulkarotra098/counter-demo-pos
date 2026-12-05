// Menus for the demo restaurants, in the same CSV format the Menu screen imports (prices in rupees).
// All synthetic: invented dishes lists and prices for a demo, not any real restaurant's menu.
const HEAD = 'name,category,price,station,variants,modifiers,aliases,available,favorite';

export const UDUPI_MENU_CSV = `${HEAD}
Idli,Tiffin,,food,2 pcs:50|4 pcs:90,Extra sambar:0|Ghee:20,idly,yes,yes
Medu Vada,Tiffin,,food,1 pc:35|2 pcs:65,Extra chutney:0,vada|uddina vada,yes,yes
Idli Vada,Tiffin,70,food,,Extra sambar:0|Ghee:20,iv,yes,yes
Khara Bath,Tiffin,60,food,,Ghee:20,upma|kb,yes,no
Kesari Bath,Tiffin,55,food,,,sheera|kesari,yes,no
Chow Chow Bath,Tiffin,95,food,,Ghee:20,ccb,yes,yes
Ven Pongal,Tiffin,75,food,,Ghee:20,pongal,yes,no
Plain Dosa,Dosa,70,food,,Ghee roast:20|Extra chutney:0,pd,yes,no
Masala Dosa,Dosa,90,food,,Butter:20|Ghee:20|Extra palya:15,md|masala,yes,yes
Set Dosa,Dosa,85,food,,Butter:20,set,yes,no
Rava Masala Dosa,Dosa,110,food,,Ghee:20|Onion:10,rava|rmd,yes,no
Mysore Masala Dosa,Dosa,105,food,,Butter:20|Ghee:20,mmd|mysore,yes,yes
Onion Uttapam,Dosa,95,food,,Ghee:20,uttapam,yes,no
Mini Meals,Meals,140,food,,Extra rice:30|Curd:20,meals,yes,no
Curd Rice,Meals,80,food,,Pomegranate:15,mosaranna,yes,no
Bisi Bele Bath,Meals,95,food,,Ghee:20|Boondi:10,bbb|bisibele,yes,no
Filter Coffee,Coffee & Drinks,,drinks,By-two:20|Full:35,Less sugar:0|No sugar:0|Strong:0,fc|kaapi,yes,yes
Badam Milk,Coffee & Drinks,,drinks,Hot:55|Cold:65,Less sugar:0,badam,yes,no
Tea,Coffee & Drinks,25,drinks,,Less sugar:0,chai,yes,no
Buttermilk,Coffee & Drinks,35,drinks,,Masala:0,majjige|chaas,yes,no
Fresh Lime Juice,Coffee & Drinks,45,drinks,,Salted:0|Sweet:0,lime|nimbu,yes,no
Mysore Pak,Sweets,40,food,,,pak,yes,no
`;

export const BIRYANI_MENU_CSV = `${HEAD}
Chicken Dum Biryani,Biryani,,food,Single:280|Full:450|Family pack:899,Extra raita:30|Extra salan:40|Boiled egg:20,cb|chicken biryani,yes,yes
Mutton Dum Biryani,Biryani,,food,Single:360|Full:580|Family pack:1150,Extra raita:30|Extra salan:40,mb|mutton,yes,yes
Veg Dum Biryani,Biryani,,food,Single:220|Full:360,Extra raita:30|Paneer:60,vb|veg biryani,yes,no
Egg Biryani,Biryani,,food,Single:230|Full:380,Extra raita:30,eb,yes,no
Chicken 65,Starters,260,food,,Extra spicy:0|Less spicy:0,c65,yes,yes
Chicken Tikka Kebab,Starters,320,food,,Extra chutney:0,tikka,yes,no
Seekh Kebab,Starters,340,food,,Extra onion:0,seekh,yes,no
Paneer Tikka,Starters,280,food,,Extra chutney:0,pt,yes,no
Apollo Fish,Starters,340,food,,Extra spicy:0,fish,yes,no
Haleem,Specials,,food,Bowl:220|Large:380,Extra fried onion:20|Lemon:0,haleem,yes,no
Mirchi Ka Salan,Sides,90,food,,,salan,yes,no
Rumali Roti,Sides,30,food,,Butter:10,roti|rumali,yes,no
Raita,Sides,40,food,,,raita,yes,no
Double Ka Meetha,Desserts,110,food,,Extra rabdi:40,dkm|double,yes,yes
Qubani Ka Meetha,Desserts,130,food,,Cream:30,qubani|apricot,yes,no
Phirni,Desserts,90,food,,,phirni,yes,no
Irani Chai,Drinks,40,drinks,,Less sugar:0|Osmania biscuit:20,chai|irani,yes,yes
Sweet Lassi,Drinks,80,drinks,,Malai:20,lassi,yes,no
Cold Drink,Drinks,40,drinks,,Chilled:0,soda|soft drink,yes,no
Mineral Water,Drinks,20,drinks,,,water,yes,no
`;

export const CHAAT_MENU_CSV = `${HEAD}
Pani Puri,Chaat,,food,6 pcs:60|10 pcs:90,Extra spicy:0|Sweet chutney:0|Dahi:20,golgappa|pp|gol gappe,yes,yes
Papdi Chaat,Chaat,90,food,,Extra dahi:20|No onion:0,papdi,yes,yes
Aloo Tikki Chaat,Chaat,100,food,,Extra chole:30|Less spicy:0,tikki|att,yes,yes
Dahi Bhalla,Chaat,110,food,,Extra saunth:0,bhalla|dahi vada,yes,no
Raj Kachori,Chaat,130,food,,Extra dahi:20,kachori|rk,yes,no
Bhel Puri,Chaat,70,food,,No onion:0|Extra sev:10,bhel,yes,no
Chole Bhature,Meals,,food,1 bhatura:120|2 bhature:170,Extra chole:40|Onion salad:0|Paneer bhatura:30,cb|chole,yes,yes
Rajma Chawal,Meals,150,food,,Extra rajma:40|Ghee:20,rajma,yes,no
Amritsari Kulcha,Meals,160,food,,Extra butter:20|Extra chole:40,kulcha,yes,no
Samosa,Snacks,,food,1 pc:25|2 pcs:45,Chole:30|Chutney:0,samosa,yes,yes
Paneer Pakora,Snacks,120,food,,Extra chutney:0,pakora,yes,no
Jalebi,Sweets,,food,100 g:60|250 g:140,Rabdi:40,jalebi,yes,yes
Gulab Jamun,Sweets,60,food,,Hot:0,gj|jamun,yes,no
Kulfi Falooda,Sweets,140,food,,Extra rabdi:30,kulfi|falooda,yes,no
Sweet Lassi,Drinks,,drinks,Regular:70|Large:100,Malai:20,lassi,yes,yes
Masala Chaas,Drinks,45,drinks,,,chaas|chhachh,yes,no
Masala Chai,Drinks,30,drinks,,Less sugar:0,chai,yes,no
Shikanji,Drinks,50,drinks,,Soda:10,nimbu|shikanjvi,yes,no
Kesar Badam Milk,Drinks,80,drinks,,Hot:0|Cold:0,badam,yes,no
`;

export const THALI_MENU_CSV = `${HEAD}
Gujarati Thali,Thali,,food,Fixed:280|Unlimited:380,Extra farsan:60|Extra sweet:50|Jain:0,thali|gt,yes,yes
Kathiyawadi Thali,Thali,,food,Fixed:320|Unlimited:420,Extra rotla:20|Jain:0,kathiyawadi|kt,yes,yes
Mini Thali,Thali,190,food,,Extra roti:15|Jain:0,mini,yes,no
Khaman,Farsan,,food,250 g:70|500 g:130,Extra chutney:0|Sev:10,khaman,yes,yes
Khandvi,Farsan,,food,250 g:90|500 g:170,,khandvi,yes,no
Fafda Jalebi,Farsan,120,food,,Extra kadhi:0|Papaiya sambharo:0,fafda|fj,yes,yes
Dhokla,Farsan,,food,250 g:60|500 g:110,Extra chutney:0,dhokla,yes,no
Patra,Farsan,80,food,,,patra|alu vadi,yes,no
Methi Thepla,Farsan,,food,4 pcs:80|8 pcs:150,Chundo:20|Curd:20,thepla,yes,no
Undhiyu Puri,Specials,220,food,,Extra puri:30|Jain:0,undhiyu,yes,no
Sev Tameta,Specials,160,food,,Extra sev:15,sev tamatar,yes,no
Dal Dhokli,Specials,150,food,,Ghee:20,dhokli,yes,no
Khichdi Kadhi,Specials,170,food,,Ghee:20|Papad:15,khichdi,yes,no
Shrikhand,Sweets,,food,100 g:60|250 g:140,Kesar:0|Elaichi:0,shrikhand,yes,no
Mohanthal,Sweets,70,food,,,mohanthal,yes,no
Basundi,Sweets,90,food,,,basundi,yes,no
Masala Chaas,Drinks,40,drinks,,,chaas|buttermilk,yes,yes
Kesar Lassi,Drinks,90,drinks,,,lassi,yes,no
Aam Panna,Drinks,70,drinks,,,panna|kairi,yes,no
Masala Chai,Drinks,25,drinks,,Less sugar:0|No sugar:0,chai|cha,yes,no
`;
