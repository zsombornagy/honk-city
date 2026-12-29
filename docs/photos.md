# Photo album

What the game looks like: the city, the cars and the people, at 4 times of the day next to each other.

**See something you do not like?** Every photo has its name below it. Double-click the name to select all of it, copy
it, and say what is wrong: "`car_bean_front_night`: the lamps are too bright". Without the time at the end,
`car_bean_front` means all 4 photos of that row. Click a photo to see it bigger.

**After a change** take the photos again. Nobody has to edit this page: it is written by the same command.

```bash
npm run photos                        # all of them
npm run photos -- car_bean            # only those whose name starts like this
npm run photos -- car_bean_front_night view_inside
```

The camera, the clock and chance are fixed, so a photo only changes when the game does. The list is in
`tools/photoList.mjs`.

- [The whole city](#the-whole-city)
- [Streets](#streets)
- [Blocks from above](#blocks-from-above)
- [Buildings](#buildings)
- [Nature](#nature)
- [Things in the street](#things-in-the-street)
- [Cars](#cars)
- [What the player sees](#what-the-player-sees)
- [Other cars](#other-cars)
- [Broken cars](#broken-cars)
- [People](#people)

## The whole city

### From the south

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![From the south](photos/city_from_south_dawn.webp)](photos/city_from_south_dawn.webp) | [![From the south](photos/city_from_south_day.webp)](photos/city_from_south_day.webp) | [![From the south](photos/city_from_south_evening.webp)](photos/city_from_south_evening.webp) | [![From the south](photos/city_from_south_night.webp)](photos/city_from_south_night.webp) |
| `city_from_south_dawn` | `city_from_south_day` | `city_from_south_evening` | `city_from_south_night` |

### From the east

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![From the east](photos/city_from_east_dawn.webp)](photos/city_from_east_dawn.webp) | [![From the east](photos/city_from_east_day.webp)](photos/city_from_east_day.webp) | [![From the east](photos/city_from_east_evening.webp)](photos/city_from_east_evening.webp) | [![From the east](photos/city_from_east_night.webp)](photos/city_from_east_night.webp) |
| `city_from_east_dawn` | `city_from_east_day` | `city_from_east_evening` | `city_from_east_night` |

### From the north

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![From the north](photos/city_from_north_dawn.webp)](photos/city_from_north_dawn.webp) | [![From the north](photos/city_from_north_day.webp)](photos/city_from_north_day.webp) | [![From the north](photos/city_from_north_evening.webp)](photos/city_from_north_evening.webp) | [![From the north](photos/city_from_north_night.webp)](photos/city_from_north_night.webp) |
| `city_from_north_dawn` | `city_from_north_day` | `city_from_north_evening` | `city_from_north_night` |

### From the west

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![From the west](photos/city_from_west_dawn.webp)](photos/city_from_west_dawn.webp) | [![From the west](photos/city_from_west_day.webp)](photos/city_from_west_day.webp) | [![From the west](photos/city_from_west_evening.webp)](photos/city_from_west_evening.webp) | [![From the west](photos/city_from_west_night.webp)](photos/city_from_west_night.webp) |
| `city_from_west_dawn` | `city_from_west_day` | `city_from_west_evening` | `city_from_west_night` |

### Straight down

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Straight down](photos/city_from_above_dawn.webp)](photos/city_from_above_dawn.webp) | [![Straight down](photos/city_from_above_day.webp)](photos/city_from_above_day.webp) | [![Straight down](photos/city_from_above_evening.webp)](photos/city_from_above_evening.webp) | [![Straight down](photos/city_from_above_night.webp)](photos/city_from_above_night.webp) |
| `city_from_above_dawn` | `city_from_above_day` | `city_from_above_evening` | `city_from_above_night` |

### Over the roofs

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Over the roofs](photos/city_over_roofs_dawn.webp)](photos/city_over_roofs_dawn.webp) | [![Over the roofs](photos/city_over_roofs_day.webp)](photos/city_over_roofs_day.webp) | [![Over the roofs](photos/city_over_roofs_evening.webp)](photos/city_over_roofs_evening.webp) | [![Over the roofs](photos/city_over_roofs_night.webp)](photos/city_over_roofs_night.webp) |
| `city_over_roofs_dawn` | `city_over_roofs_day` | `city_over_roofs_evening` | `city_over_roofs_night` |

### From the beach

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![From the beach](photos/city_from_beach_dawn.webp)](photos/city_from_beach_dawn.webp) | [![From the beach](photos/city_from_beach_day.webp)](photos/city_from_beach_day.webp) | [![From the beach](photos/city_from_beach_evening.webp)](photos/city_from_beach_evening.webp) | [![From the beach](photos/city_from_beach_night.webp)](photos/city_from_beach_night.webp) |
| `city_from_beach_dawn` | `city_from_beach_day` | `city_from_beach_evening` | `city_from_beach_night` |

### Out to sea

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Out to sea](photos/city_out_to_sea_dawn.webp)](photos/city_out_to_sea_dawn.webp) | [![Out to sea](photos/city_out_to_sea_day.webp)](photos/city_out_to_sea_day.webp) | [![Out to sea](photos/city_out_to_sea_evening.webp)](photos/city_out_to_sea_evening.webp) | [![Out to sea](photos/city_out_to_sea_night.webp)](photos/city_out_to_sea_night.webp) |
| `city_out_to_sea_dawn` | `city_out_to_sea_day` | `city_out_to_sea_evening` | `city_out_to_sea_night` |

### The sky in the west

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![The sky in the west](photos/city_sky_west_dawn.webp)](photos/city_sky_west_dawn.webp) | [![The sky in the west](photos/city_sky_west_day.webp)](photos/city_sky_west_day.webp) | [![The sky in the west](photos/city_sky_west_evening.webp)](photos/city_sky_west_evening.webp) | [![The sky in the west](photos/city_sky_west_night.webp)](photos/city_sky_west_night.webp) |
| `city_sky_west_dawn` | `city_sky_west_day` | `city_sky_west_evening` | `city_sky_west_night` |

### The sky in the south

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![The sky in the south](photos/city_sky_south_dawn.webp)](photos/city_sky_south_dawn.webp) | [![The sky in the south](photos/city_sky_south_day.webp)](photos/city_sky_south_day.webp) | [![The sky in the south](photos/city_sky_south_evening.webp)](photos/city_sky_south_evening.webp) | [![The sky in the south](photos/city_sky_south_night.webp)](photos/city_sky_south_night.webp) |
| `city_sky_south_dawn` | `city_sky_south_day` | `city_sky_south_evening` | `city_sky_south_night` |

### The sky in the east

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![The sky in the east](photos/city_sky_east_dawn.webp)](photos/city_sky_east_dawn.webp) | [![The sky in the east](photos/city_sky_east_day.webp)](photos/city_sky_east_day.webp) | [![The sky in the east](photos/city_sky_east_evening.webp)](photos/city_sky_east_evening.webp) | [![The sky in the east](photos/city_sky_east_night.webp)](photos/city_sky_east_night.webp) |
| `city_sky_east_dawn` | `city_sky_east_day` | `city_sky_east_evening` | `city_sky_east_night` |

## Streets

### In the middle of town

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![In the middle of town](photos/street_middle_dawn.webp)](photos/street_middle_dawn.webp) | [![In the middle of town](photos/street_middle_day.webp)](photos/street_middle_day.webp) | [![In the middle of town](photos/street_middle_evening.webp)](photos/street_middle_evening.webp) | [![In the middle of town](photos/street_middle_night.webp)](photos/street_middle_night.webp) |
| `street_middle_dawn` | `street_middle_day` | `street_middle_evening` | `street_middle_night` |

### Looking east

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Looking east](photos/street_east_dawn.webp)](photos/street_east_dawn.webp) | [![Looking east](photos/street_east_day.webp)](photos/street_east_day.webp) | [![Looking east](photos/street_east_evening.webp)](photos/street_east_evening.webp) | [![Looking east](photos/street_east_night.webp)](photos/street_east_night.webp) |
| `street_east_dawn` | `street_east_day` | `street_east_evening` | `street_east_night` |

### Looking west

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Looking west](photos/street_west_dawn.webp)](photos/street_west_dawn.webp) | [![Looking west](photos/street_west_day.webp)](photos/street_west_day.webp) | [![Looking west](photos/street_west_evening.webp)](photos/street_west_evening.webp) | [![Looking west](photos/street_west_night.webp)](photos/street_west_night.webp) |
| `street_west_dawn` | `street_west_day` | `street_west_evening` | `street_west_night` |

### A crossing

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![A crossing](photos/street_crossing_dawn.webp)](photos/street_crossing_dawn.webp) | [![A crossing](photos/street_crossing_day.webp)](photos/street_crossing_day.webp) | [![A crossing](photos/street_crossing_evening.webp)](photos/street_crossing_evening.webp) | [![A crossing](photos/street_crossing_night.webp)](photos/street_crossing_night.webp) |
| `street_crossing_dawn` | `street_crossing_day` | `street_crossing_evening` | `street_crossing_night` |

### Between the houses

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Between the houses](photos/street_houses_dawn.webp)](photos/street_houses_dawn.webp) | [![Between the houses](photos/street_houses_day.webp)](photos/street_houses_day.webp) | [![Between the houses](photos/street_houses_evening.webp)](photos/street_houses_evening.webp) | [![Between the houses](photos/street_houses_night.webp)](photos/street_houses_night.webp) |
| `street_houses_dawn` | `street_houses_day` | `street_houses_evening` | `street_houses_night` |

### On the pavement in front of the shops

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![On the pavement in front of the shops](photos/street_pavement_dawn.webp)](photos/street_pavement_dawn.webp) | [![On the pavement in front of the shops](photos/street_pavement_day.webp)](photos/street_pavement_day.webp) | [![On the pavement in front of the shops](photos/street_pavement_evening.webp)](photos/street_pavement_evening.webp) | [![On the pavement in front of the shops](photos/street_pavement_night.webp)](photos/street_pavement_night.webp) |
| `street_pavement_dawn` | `street_pavement_day` | `street_pavement_evening` | `street_pavement_night` |

### The road itself

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![The road itself](photos/street_road_surface_dawn.webp)](photos/street_road_surface_dawn.webp) | [![The road itself](photos/street_road_surface_day.webp)](photos/street_road_surface_day.webp) | [![The road itself](photos/street_road_surface_evening.webp)](photos/street_road_surface_evening.webp) | [![The road itself](photos/street_road_surface_night.webp)](photos/street_road_surface_night.webp) |
| `street_road_surface_dawn` | `street_road_surface_day` | `street_road_surface_evening` | `street_road_surface_night` |

### A street lamp

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![A street lamp](photos/street_lamp_dawn.webp)](photos/street_lamp_dawn.webp) | [![A street lamp](photos/street_lamp_day.webp)](photos/street_lamp_day.webp) | [![A street lamp](photos/street_lamp_evening.webp)](photos/street_lamp_evening.webp) | [![A street lamp](photos/street_lamp_night.webp)](photos/street_lamp_night.webp) |
| `street_lamp_dawn` | `street_lamp_day` | `street_lamp_evening` | `street_lamp_night` |

## Blocks from above

### Houses

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Houses](photos/block_houses_dawn.webp)](photos/block_houses_dawn.webp) | [![Houses](photos/block_houses_day.webp)](photos/block_houses_day.webp) | [![Houses](photos/block_houses_evening.webp)](photos/block_houses_evening.webp) | [![Houses](photos/block_houses_night.webp)](photos/block_houses_night.webp) |
| `block_houses_dawn` | `block_houses_day` | `block_houses_evening` | `block_houses_night` |

### Shops

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Shops](photos/block_shops_dawn.webp)](photos/block_shops_dawn.webp) | [![Shops](photos/block_shops_day.webp)](photos/block_shops_day.webp) | [![Shops](photos/block_shops_evening.webp)](photos/block_shops_evening.webp) | [![Shops](photos/block_shops_night.webp)](photos/block_shops_night.webp) |
| `block_shops_dawn` | `block_shops_day` | `block_shops_evening` | `block_shops_night` |

### Towers

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Towers](photos/block_towers_dawn.webp)](photos/block_towers_dawn.webp) | [![Towers](photos/block_towers_day.webp)](photos/block_towers_day.webp) | [![Towers](photos/block_towers_evening.webp)](photos/block_towers_evening.webp) | [![Towers](photos/block_towers_night.webp)](photos/block_towers_night.webp) |
| `block_towers_dawn` | `block_towers_day` | `block_towers_evening` | `block_towers_night` |

### Park

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Park](photos/block_park_dawn.webp)](photos/block_park_dawn.webp) | [![Park](photos/block_park_day.webp)](photos/block_park_day.webp) | [![Park](photos/block_park_evening.webp)](photos/block_park_evening.webp) | [![Park](photos/block_park_night.webp)](photos/block_park_night.webp) |
| `block_park_dawn` | `block_park_day` | `block_park_evening` | `block_park_night` |

### Duck pond

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Duck pond](photos/block_lake_dawn.webp)](photos/block_lake_dawn.webp) | [![Duck pond](photos/block_lake_day.webp)](photos/block_lake_day.webp) | [![Duck pond](photos/block_lake_evening.webp)](photos/block_lake_evening.webp) | [![Duck pond](photos/block_lake_night.webp)](photos/block_lake_night.webp) |
| `block_lake_dawn` | `block_lake_day` | `block_lake_evening` | `block_lake_night` |

### Stunt yard

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Stunt yard](photos/block_stunt_yard_dawn.webp)](photos/block_stunt_yard_dawn.webp) | [![Stunt yard](photos/block_stunt_yard_day.webp)](photos/block_stunt_yard_day.webp) | [![Stunt yard](photos/block_stunt_yard_evening.webp)](photos/block_stunt_yard_evening.webp) | [![Stunt yard](photos/block_stunt_yard_night.webp)](photos/block_stunt_yard_night.webp) |
| `block_stunt_yard_dawn` | `block_stunt_yard_day` | `block_stunt_yard_evening` | `block_stunt_yard_night` |

### Fountain square

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Fountain square](photos/block_fountain_square_dawn.webp)](photos/block_fountain_square_dawn.webp) | [![Fountain square](photos/block_fountain_square_day.webp)](photos/block_fountain_square_day.webp) | [![Fountain square](photos/block_fountain_square_evening.webp)](photos/block_fountain_square_evening.webp) | [![Fountain square](photos/block_fountain_square_night.webp)](photos/block_fountain_square_night.webp) |
| `block_fountain_square_dawn` | `block_fountain_square_day` | `block_fountain_square_evening` | `block_fountain_square_night` |

### Pizzeria

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Pizzeria](photos/block_pizzeria_dawn.webp)](photos/block_pizzeria_dawn.webp) | [![Pizzeria](photos/block_pizzeria_day.webp)](photos/block_pizzeria_day.webp) | [![Pizzeria](photos/block_pizzeria_evening.webp)](photos/block_pizzeria_evening.webp) | [![Pizzeria](photos/block_pizzeria_night.webp)](photos/block_pizzeria_night.webp) |
| `block_pizzeria_dawn` | `block_pizzeria_day` | `block_pizzeria_evening` | `block_pizzeria_night` |

### Garage

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Garage](photos/block_garage_dawn.webp)](photos/block_garage_dawn.webp) | [![Garage](photos/block_garage_day.webp)](photos/block_garage_day.webp) | [![Garage](photos/block_garage_evening.webp)](photos/block_garage_evening.webp) | [![Garage](photos/block_garage_night.webp)](photos/block_garage_night.webp) |
| `block_garage_dawn` | `block_garage_day` | `block_garage_evening` | `block_garage_night` |

### Hospital

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Hospital](photos/block_hospital_dawn.webp)](photos/block_hospital_dawn.webp) | [![Hospital](photos/block_hospital_day.webp)](photos/block_hospital_day.webp) | [![Hospital](photos/block_hospital_evening.webp)](photos/block_hospital_evening.webp) | [![Hospital](photos/block_hospital_night.webp)](photos/block_hospital_night.webp) |
| `block_hospital_dawn` | `block_hospital_day` | `block_hospital_evening` | `block_hospital_night` |

### School

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![School](photos/block_school_dawn.webp)](photos/block_school_dawn.webp) | [![School](photos/block_school_day.webp)](photos/block_school_day.webp) | [![School](photos/block_school_evening.webp)](photos/block_school_evening.webp) | [![School](photos/block_school_night.webp)](photos/block_school_night.webp) |
| `block_school_dawn` | `block_school_day` | `block_school_evening` | `block_school_night` |

### Fire station

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Fire station](photos/block_fire_station_dawn.webp)](photos/block_fire_station_dawn.webp) | [![Fire station](photos/block_fire_station_day.webp)](photos/block_fire_station_day.webp) | [![Fire station](photos/block_fire_station_evening.webp)](photos/block_fire_station_evening.webp) | [![Fire station](photos/block_fire_station_night.webp)](photos/block_fire_station_night.webp) |
| `block_fire_station_dawn` | `block_fire_station_day` | `block_fire_station_evening` | `block_fire_station_night` |

### Police station

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Police station](photos/block_police_station_dawn.webp)](photos/block_police_station_dawn.webp) | [![Police station](photos/block_police_station_day.webp)](photos/block_police_station_day.webp) | [![Police station](photos/block_police_station_evening.webp)](photos/block_police_station_evening.webp) | [![Police station](photos/block_police_station_night.webp)](photos/block_police_station_night.webp) |
| `block_police_station_dawn` | `block_police_station_day` | `block_police_station_evening` | `block_police_station_night` |

## Buildings

### A house

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![A house](photos/house_a_dawn.webp)](photos/house_a_dawn.webp) | [![A house](photos/house_a_day.webp)](photos/house_a_day.webp) | [![A house](photos/house_a_evening.webp)](photos/house_a_evening.webp) | [![A house](photos/house_a_night.webp)](photos/house_a_night.webp) |
| `house_a_dawn` | `house_a_day` | `house_a_evening` | `house_a_night` |

### Another house

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Another house](photos/house_b_dawn.webp)](photos/house_b_dawn.webp) | [![Another house](photos/house_b_day.webp)](photos/house_b_day.webp) | [![Another house](photos/house_b_evening.webp)](photos/house_b_evening.webp) | [![Another house](photos/house_b_night.webp)](photos/house_b_night.webp) |
| `house_b_dawn` | `house_b_day` | `house_b_evening` | `house_b_night` |

### A third house

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![A third house](photos/house_c_dawn.webp)](photos/house_c_dawn.webp) | [![A third house](photos/house_c_day.webp)](photos/house_c_day.webp) | [![A third house](photos/house_c_evening.webp)](photos/house_c_evening.webp) | [![A third house](photos/house_c_night.webp)](photos/house_c_night.webp) |
| `house_c_dawn` | `house_c_day` | `house_c_evening` | `house_c_night` |

### A shop

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![A shop](photos/shop_a_dawn.webp)](photos/shop_a_dawn.webp) | [![A shop](photos/shop_a_day.webp)](photos/shop_a_day.webp) | [![A shop](photos/shop_a_evening.webp)](photos/shop_a_evening.webp) | [![A shop](photos/shop_a_night.webp)](photos/shop_a_night.webp) |
| `shop_a_dawn` | `shop_a_day` | `shop_a_evening` | `shop_a_night` |

### Another shop

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Another shop](photos/shop_b_dawn.webp)](photos/shop_b_dawn.webp) | [![Another shop](photos/shop_b_day.webp)](photos/shop_b_day.webp) | [![Another shop](photos/shop_b_evening.webp)](photos/shop_b_evening.webp) | [![Another shop](photos/shop_b_night.webp)](photos/shop_b_night.webp) |
| `shop_b_dawn` | `shop_b_day` | `shop_b_evening` | `shop_b_night` |

### A third shop

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![A third shop](photos/shop_c_dawn.webp)](photos/shop_c_dawn.webp) | [![A third shop](photos/shop_c_day.webp)](photos/shop_c_day.webp) | [![A third shop](photos/shop_c_evening.webp)](photos/shop_c_evening.webp) | [![A third shop](photos/shop_c_night.webp)](photos/shop_c_night.webp) |
| `shop_c_dawn` | `shop_c_day` | `shop_c_evening` | `shop_c_night` |

### A tower

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![A tower](photos/tower_a_dawn.webp)](photos/tower_a_dawn.webp) | [![A tower](photos/tower_a_day.webp)](photos/tower_a_day.webp) | [![A tower](photos/tower_a_evening.webp)](photos/tower_a_evening.webp) | [![A tower](photos/tower_a_night.webp)](photos/tower_a_night.webp) |
| `tower_a_dawn` | `tower_a_day` | `tower_a_evening` | `tower_a_night` |

### Another tower

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Another tower](photos/tower_b_dawn.webp)](photos/tower_b_dawn.webp) | [![Another tower](photos/tower_b_day.webp)](photos/tower_b_day.webp) | [![Another tower](photos/tower_b_evening.webp)](photos/tower_b_evening.webp) | [![Another tower](photos/tower_b_night.webp)](photos/tower_b_night.webp) |
| `tower_b_dawn` | `tower_b_day` | `tower_b_evening` | `tower_b_night` |

### Pizzeria

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Pizzeria](photos/pizzeria_dawn.webp)](photos/pizzeria_dawn.webp) | [![Pizzeria](photos/pizzeria_day.webp)](photos/pizzeria_day.webp) | [![Pizzeria](photos/pizzeria_evening.webp)](photos/pizzeria_evening.webp) | [![Pizzeria](photos/pizzeria_night.webp)](photos/pizzeria_night.webp) |
| `pizzeria_dawn` | `pizzeria_day` | `pizzeria_evening` | `pizzeria_night` |

### Garage

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Garage](photos/garage_dawn.webp)](photos/garage_dawn.webp) | [![Garage](photos/garage_day.webp)](photos/garage_day.webp) | [![Garage](photos/garage_evening.webp)](photos/garage_evening.webp) | [![Garage](photos/garage_night.webp)](photos/garage_night.webp) |
| `garage_dawn` | `garage_day` | `garage_evening` | `garage_night` |

### Hospital

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Hospital](photos/hospital_dawn.webp)](photos/hospital_dawn.webp) | [![Hospital](photos/hospital_day.webp)](photos/hospital_day.webp) | [![Hospital](photos/hospital_evening.webp)](photos/hospital_evening.webp) | [![Hospital](photos/hospital_night.webp)](photos/hospital_night.webp) |
| `hospital_dawn` | `hospital_day` | `hospital_evening` | `hospital_night` |

### School

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![School](photos/school_dawn.webp)](photos/school_dawn.webp) | [![School](photos/school_day.webp)](photos/school_day.webp) | [![School](photos/school_evening.webp)](photos/school_evening.webp) | [![School](photos/school_night.webp)](photos/school_night.webp) |
| `school_dawn` | `school_day` | `school_evening` | `school_night` |

### Fire station

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Fire station](photos/fire_station_dawn.webp)](photos/fire_station_dawn.webp) | [![Fire station](photos/fire_station_day.webp)](photos/fire_station_day.webp) | [![Fire station](photos/fire_station_evening.webp)](photos/fire_station_evening.webp) | [![Fire station](photos/fire_station_night.webp)](photos/fire_station_night.webp) |
| `fire_station_dawn` | `fire_station_day` | `fire_station_evening` | `fire_station_night` |

### Police station

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Police station](photos/police_station_dawn.webp)](photos/police_station_dawn.webp) | [![Police station](photos/police_station_day.webp)](photos/police_station_day.webp) | [![Police station](photos/police_station_evening.webp)](photos/police_station_evening.webp) | [![Police station](photos/police_station_night.webp)](photos/police_station_night.webp) |
| `police_station_dawn` | `police_station_day` | `police_station_evening` | `police_station_night` |

### A shop window from close up

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![A shop window from close up](photos/window_shop_dawn.webp)](photos/window_shop_dawn.webp) | [![A shop window from close up](photos/window_shop_day.webp)](photos/window_shop_day.webp) | [![A shop window from close up](photos/window_shop_evening.webp)](photos/window_shop_evening.webp) | [![A shop window from close up](photos/window_shop_night.webp)](photos/window_shop_night.webp) |
| `window_shop_dawn` | `window_shop_day` | `window_shop_evening` | `window_shop_night` |

## Nature

### Trees in the park

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Trees in the park](photos/nature_trees_dawn.webp)](photos/nature_trees_dawn.webp) | [![Trees in the park](photos/nature_trees_day.webp)](photos/nature_trees_day.webp) | [![Trees in the park](photos/nature_trees_evening.webp)](photos/nature_trees_evening.webp) | [![Trees in the park](photos/nature_trees_night.webp)](photos/nature_trees_night.webp) |
| `nature_trees_dawn` | `nature_trees_day` | `nature_trees_evening` | `nature_trees_night` |

### Grass from close up

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Grass from close up](photos/nature_grass_dawn.webp)](photos/nature_grass_dawn.webp) | [![Grass from close up](photos/nature_grass_day.webp)](photos/nature_grass_day.webp) | [![Grass from close up](photos/nature_grass_evening.webp)](photos/nature_grass_evening.webp) | [![Grass from close up](photos/nature_grass_night.webp)](photos/nature_grass_night.webp) |
| `nature_grass_dawn` | `nature_grass_day` | `nature_grass_evening` | `nature_grass_night` |

### A garden with bushes

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![A garden with bushes](photos/nature_garden_dawn.webp)](photos/nature_garden_dawn.webp) | [![A garden with bushes](photos/nature_garden_day.webp)](photos/nature_garden_day.webp) | [![A garden with bushes](photos/nature_garden_evening.webp)](photos/nature_garden_evening.webp) | [![A garden with bushes](photos/nature_garden_night.webp)](photos/nature_garden_night.webp) |
| `nature_garden_dawn` | `nature_garden_day` | `nature_garden_evening` | `nature_garden_night` |

### The duck pond

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![The duck pond](photos/nature_pond_dawn.webp)](photos/nature_pond_dawn.webp) | [![The duck pond](photos/nature_pond_day.webp)](photos/nature_pond_day.webp) | [![The duck pond](photos/nature_pond_evening.webp)](photos/nature_pond_evening.webp) | [![The duck pond](photos/nature_pond_night.webp)](photos/nature_pond_night.webp) |
| `nature_pond_dawn` | `nature_pond_day` | `nature_pond_evening` | `nature_pond_night` |

### The fountain

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![The fountain](photos/nature_fountain_dawn.webp)](photos/nature_fountain_dawn.webp) | [![The fountain](photos/nature_fountain_day.webp)](photos/nature_fountain_day.webp) | [![The fountain](photos/nature_fountain_evening.webp)](photos/nature_fountain_evening.webp) | [![The fountain](photos/nature_fountain_night.webp)](photos/nature_fountain_night.webp) |
| `nature_fountain_dawn` | `nature_fountain_day` | `nature_fountain_evening` | `nature_fountain_night` |

### Beach and waves

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Beach and waves](photos/nature_beach_dawn.webp)](photos/nature_beach_dawn.webp) | [![Beach and waves](photos/nature_beach_day.webp)](photos/nature_beach_day.webp) | [![Beach and waves](photos/nature_beach_evening.webp)](photos/nature_beach_evening.webp) | [![Beach and waves](photos/nature_beach_night.webp)](photos/nature_beach_night.webp) |
| `nature_beach_dawn` | `nature_beach_day` | `nature_beach_evening` | `nature_beach_night` |

### Rocks in the water

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Rocks in the water](photos/nature_rocks_dawn.webp)](photos/nature_rocks_dawn.webp) | [![Rocks in the water](photos/nature_rocks_day.webp)](photos/nature_rocks_day.webp) | [![Rocks in the water](photos/nature_rocks_evening.webp)](photos/nature_rocks_evening.webp) | [![Rocks in the water](photos/nature_rocks_night.webp)](photos/nature_rocks_night.webp) |
| `nature_rocks_dawn` | `nature_rocks_day` | `nature_rocks_evening` | `nature_rocks_night` |

## Things in the street

### Bench

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Bench](photos/thing_bench_dawn.webp)](photos/thing_bench_dawn.webp) | [![Bench](photos/thing_bench_day.webp)](photos/thing_bench_day.webp) | [![Bench](photos/thing_bench_evening.webp)](photos/thing_bench_evening.webp) | [![Bench](photos/thing_bench_night.webp)](photos/thing_bench_night.webp) |
| `thing_bench_dawn` | `thing_bench_day` | `thing_bench_evening` | `thing_bench_night` |

### Hydrant

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Hydrant](photos/thing_hydrant_dawn.webp)](photos/thing_hydrant_dawn.webp) | [![Hydrant](photos/thing_hydrant_day.webp)](photos/thing_hydrant_day.webp) | [![Hydrant](photos/thing_hydrant_evening.webp)](photos/thing_hydrant_evening.webp) | [![Hydrant](photos/thing_hydrant_night.webp)](photos/thing_hydrant_night.webp) |
| `thing_hydrant_dawn` | `thing_hydrant_day` | `thing_hydrant_evening` | `thing_hydrant_night` |

### Bin

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Bin](photos/thing_bin_dawn.webp)](photos/thing_bin_dawn.webp) | [![Bin](photos/thing_bin_day.webp)](photos/thing_bin_day.webp) | [![Bin](photos/thing_bin_evening.webp)](photos/thing_bin_evening.webp) | [![Bin](photos/thing_bin_night.webp)](photos/thing_bin_night.webp) |
| `thing_bin_dawn` | `thing_bin_day` | `thing_bin_evening` | `thing_bin_night` |

### Mailbox

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Mailbox](photos/thing_mailbox_dawn.webp)](photos/thing_mailbox_dawn.webp) | [![Mailbox](photos/thing_mailbox_day.webp)](photos/thing_mailbox_day.webp) | [![Mailbox](photos/thing_mailbox_evening.webp)](photos/thing_mailbox_evening.webp) | [![Mailbox](photos/thing_mailbox_night.webp)](photos/thing_mailbox_night.webp) |
| `thing_mailbox_dawn` | `thing_mailbox_day` | `thing_mailbox_evening` | `thing_mailbox_night` |

### Crates

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Crates](photos/thing_crate_dawn.webp)](photos/thing_crate_dawn.webp) | [![Crates](photos/thing_crate_day.webp)](photos/thing_crate_day.webp) | [![Crates](photos/thing_crate_evening.webp)](photos/thing_crate_evening.webp) | [![Crates](photos/thing_crate_night.webp)](photos/thing_crate_night.webp) |
| `thing_crate_dawn` | `thing_crate_day` | `thing_crate_evening` | `thing_crate_night` |

### Traffic cones

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Traffic cones](photos/thing_cone_dawn.webp)](photos/thing_cone_dawn.webp) | [![Traffic cones](photos/thing_cone_day.webp)](photos/thing_cone_day.webp) | [![Traffic cones](photos/thing_cone_evening.webp)](photos/thing_cone_evening.webp) | [![Traffic cones](photos/thing_cone_night.webp)](photos/thing_cone_night.webp) |
| `thing_cone_dawn` | `thing_cone_day` | `thing_cone_evening` | `thing_cone_night` |

### A ramp on the beach

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![A ramp on the beach](photos/thing_ramp_dawn.webp)](photos/thing_ramp_dawn.webp) | [![A ramp on the beach](photos/thing_ramp_day.webp)](photos/thing_ramp_day.webp) | [![A ramp on the beach](photos/thing_ramp_evening.webp)](photos/thing_ramp_evening.webp) | [![A ramp on the beach](photos/thing_ramp_night.webp)](photos/thing_ramp_night.webp) |
| `thing_ramp_dawn` | `thing_ramp_day` | `thing_ramp_evening` | `thing_ramp_night` |

### Bowling pins

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Bowling pins](photos/thing_bowling_dawn.webp)](photos/thing_bowling_dawn.webp) | [![Bowling pins](photos/thing_bowling_day.webp)](photos/thing_bowling_day.webp) | [![Bowling pins](photos/thing_bowling_evening.webp)](photos/thing_bowling_evening.webp) | [![Bowling pins](photos/thing_bowling_night.webp)](photos/thing_bowling_night.webp) |
| `thing_bowling_dawn` | `thing_bowling_day` | `thing_bowling_evening` | `thing_bowling_night` |

## Cars

### Bean, from the front

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Bean, from the front](photos/car_bean_front_dawn.webp)](photos/car_bean_front_dawn.webp) | [![Bean, from the front](photos/car_bean_front_day.webp)](photos/car_bean_front_day.webp) | [![Bean, from the front](photos/car_bean_front_evening.webp)](photos/car_bean_front_evening.webp) | [![Bean, from the front](photos/car_bean_front_night.webp)](photos/car_bean_front_night.webp) |
| `car_bean_front_dawn` | `car_bean_front_day` | `car_bean_front_evening` | `car_bean_front_night` |

### Bean, from behind

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Bean, from behind](photos/car_bean_back_dawn.webp)](photos/car_bean_back_dawn.webp) | [![Bean, from behind](photos/car_bean_back_day.webp)](photos/car_bean_back_day.webp) | [![Bean, from behind](photos/car_bean_back_evening.webp)](photos/car_bean_back_evening.webp) | [![Bean, from behind](photos/car_bean_back_night.webp)](photos/car_bean_back_night.webp) |
| `car_bean_back_dawn` | `car_bean_back_day` | `car_bean_back_evening` | `car_bean_back_night` |

### Bean, from the side

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Bean, from the side](photos/car_bean_side_dawn.webp)](photos/car_bean_side_dawn.webp) | [![Bean, from the side](photos/car_bean_side_day.webp)](photos/car_bean_side_day.webp) | [![Bean, from the side](photos/car_bean_side_evening.webp)](photos/car_bean_side_evening.webp) | [![Bean, from the side](photos/car_bean_side_night.webp)](photos/car_bean_side_night.webp) |
| `car_bean_side_dawn` | `car_bean_side_day` | `car_bean_side_evening` | `car_bean_side_night` |

### Bean, from above

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Bean, from above](photos/car_bean_above_dawn.webp)](photos/car_bean_above_dawn.webp) | [![Bean, from above](photos/car_bean_above_day.webp)](photos/car_bean_above_day.webp) | [![Bean, from above](photos/car_bean_above_evening.webp)](photos/car_bean_above_evening.webp) | [![Bean, from above](photos/car_bean_above_night.webp)](photos/car_bean_above_night.webp) |
| `car_bean_above_dawn` | `car_bean_above_day` | `car_bean_above_evening` | `car_bean_above_night` |

### Muddy Buddy, from the front

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Muddy Buddy, from the front](photos/car_pickup_front_dawn.webp)](photos/car_pickup_front_dawn.webp) | [![Muddy Buddy, from the front](photos/car_pickup_front_day.webp)](photos/car_pickup_front_day.webp) | [![Muddy Buddy, from the front](photos/car_pickup_front_evening.webp)](photos/car_pickup_front_evening.webp) | [![Muddy Buddy, from the front](photos/car_pickup_front_night.webp)](photos/car_pickup_front_night.webp) |
| `car_pickup_front_dawn` | `car_pickup_front_day` | `car_pickup_front_evening` | `car_pickup_front_night` |

### Muddy Buddy, from behind

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Muddy Buddy, from behind](photos/car_pickup_back_dawn.webp)](photos/car_pickup_back_dawn.webp) | [![Muddy Buddy, from behind](photos/car_pickup_back_day.webp)](photos/car_pickup_back_day.webp) | [![Muddy Buddy, from behind](photos/car_pickup_back_evening.webp)](photos/car_pickup_back_evening.webp) | [![Muddy Buddy, from behind](photos/car_pickup_back_night.webp)](photos/car_pickup_back_night.webp) |
| `car_pickup_back_dawn` | `car_pickup_back_day` | `car_pickup_back_evening` | `car_pickup_back_night` |

### Muddy Buddy, from the side

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Muddy Buddy, from the side](photos/car_pickup_side_dawn.webp)](photos/car_pickup_side_dawn.webp) | [![Muddy Buddy, from the side](photos/car_pickup_side_day.webp)](photos/car_pickup_side_day.webp) | [![Muddy Buddy, from the side](photos/car_pickup_side_evening.webp)](photos/car_pickup_side_evening.webp) | [![Muddy Buddy, from the side](photos/car_pickup_side_night.webp)](photos/car_pickup_side_night.webp) |
| `car_pickup_side_dawn` | `car_pickup_side_day` | `car_pickup_side_evening` | `car_pickup_side_night` |

### Muddy Buddy, from above

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Muddy Buddy, from above](photos/car_pickup_above_dawn.webp)](photos/car_pickup_above_dawn.webp) | [![Muddy Buddy, from above](photos/car_pickup_above_day.webp)](photos/car_pickup_above_day.webp) | [![Muddy Buddy, from above](photos/car_pickup_above_evening.webp)](photos/car_pickup_above_evening.webp) | [![Muddy Buddy, from above](photos/car_pickup_above_night.webp)](photos/car_pickup_above_night.webp) |
| `car_pickup_above_dawn` | `car_pickup_above_day` | `car_pickup_above_evening` | `car_pickup_above_night` |

### Ice cream van, from the front

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Ice cream van, from the front](photos/car_icecream_front_dawn.webp)](photos/car_icecream_front_dawn.webp) | [![Ice cream van, from the front](photos/car_icecream_front_day.webp)](photos/car_icecream_front_day.webp) | [![Ice cream van, from the front](photos/car_icecream_front_evening.webp)](photos/car_icecream_front_evening.webp) | [![Ice cream van, from the front](photos/car_icecream_front_night.webp)](photos/car_icecream_front_night.webp) |
| `car_icecream_front_dawn` | `car_icecream_front_day` | `car_icecream_front_evening` | `car_icecream_front_night` |

### Ice cream van, from behind

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Ice cream van, from behind](photos/car_icecream_back_dawn.webp)](photos/car_icecream_back_dawn.webp) | [![Ice cream van, from behind](photos/car_icecream_back_day.webp)](photos/car_icecream_back_day.webp) | [![Ice cream van, from behind](photos/car_icecream_back_evening.webp)](photos/car_icecream_back_evening.webp) | [![Ice cream van, from behind](photos/car_icecream_back_night.webp)](photos/car_icecream_back_night.webp) |
| `car_icecream_back_dawn` | `car_icecream_back_day` | `car_icecream_back_evening` | `car_icecream_back_night` |

### Ice cream van, from the side

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Ice cream van, from the side](photos/car_icecream_side_dawn.webp)](photos/car_icecream_side_dawn.webp) | [![Ice cream van, from the side](photos/car_icecream_side_day.webp)](photos/car_icecream_side_day.webp) | [![Ice cream van, from the side](photos/car_icecream_side_evening.webp)](photos/car_icecream_side_evening.webp) | [![Ice cream van, from the side](photos/car_icecream_side_night.webp)](photos/car_icecream_side_night.webp) |
| `car_icecream_side_dawn` | `car_icecream_side_day` | `car_icecream_side_evening` | `car_icecream_side_night` |

### Ice cream van, from above

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Ice cream van, from above](photos/car_icecream_above_dawn.webp)](photos/car_icecream_above_dawn.webp) | [![Ice cream van, from above](photos/car_icecream_above_day.webp)](photos/car_icecream_above_day.webp) | [![Ice cream van, from above](photos/car_icecream_above_evening.webp)](photos/car_icecream_above_evening.webp) | [![Ice cream van, from above](photos/car_icecream_above_night.webp)](photos/car_icecream_above_night.webp) |
| `car_icecream_above_dawn` | `car_icecream_above_day` | `car_icecream_above_evening` | `car_icecream_above_night` |

### Rocket, from the front

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Rocket, from the front](photos/car_rocket_front_dawn.webp)](photos/car_rocket_front_dawn.webp) | [![Rocket, from the front](photos/car_rocket_front_day.webp)](photos/car_rocket_front_day.webp) | [![Rocket, from the front](photos/car_rocket_front_evening.webp)](photos/car_rocket_front_evening.webp) | [![Rocket, from the front](photos/car_rocket_front_night.webp)](photos/car_rocket_front_night.webp) |
| `car_rocket_front_dawn` | `car_rocket_front_day` | `car_rocket_front_evening` | `car_rocket_front_night` |

### Rocket, from behind

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Rocket, from behind](photos/car_rocket_back_dawn.webp)](photos/car_rocket_back_dawn.webp) | [![Rocket, from behind](photos/car_rocket_back_day.webp)](photos/car_rocket_back_day.webp) | [![Rocket, from behind](photos/car_rocket_back_evening.webp)](photos/car_rocket_back_evening.webp) | [![Rocket, from behind](photos/car_rocket_back_night.webp)](photos/car_rocket_back_night.webp) |
| `car_rocket_back_dawn` | `car_rocket_back_day` | `car_rocket_back_evening` | `car_rocket_back_night` |

### Rocket, from the side

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Rocket, from the side](photos/car_rocket_side_dawn.webp)](photos/car_rocket_side_dawn.webp) | [![Rocket, from the side](photos/car_rocket_side_day.webp)](photos/car_rocket_side_day.webp) | [![Rocket, from the side](photos/car_rocket_side_evening.webp)](photos/car_rocket_side_evening.webp) | [![Rocket, from the side](photos/car_rocket_side_night.webp)](photos/car_rocket_side_night.webp) |
| `car_rocket_side_dawn` | `car_rocket_side_day` | `car_rocket_side_evening` | `car_rocket_side_night` |

### Rocket, from above

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Rocket, from above](photos/car_rocket_above_dawn.webp)](photos/car_rocket_above_dawn.webp) | [![Rocket, from above](photos/car_rocket_above_day.webp)](photos/car_rocket_above_day.webp) | [![Rocket, from above](photos/car_rocket_above_evening.webp)](photos/car_rocket_above_evening.webp) | [![Rocket, from above](photos/car_rocket_above_night.webp)](photos/car_rocket_above_night.webp) |
| `car_rocket_above_dawn` | `car_rocket_above_day` | `car_rocket_above_evening` | `car_rocket_above_night` |

### Big Stomper, from the front

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Big Stomper, from the front](photos/car_monster_front_dawn.webp)](photos/car_monster_front_dawn.webp) | [![Big Stomper, from the front](photos/car_monster_front_day.webp)](photos/car_monster_front_day.webp) | [![Big Stomper, from the front](photos/car_monster_front_evening.webp)](photos/car_monster_front_evening.webp) | [![Big Stomper, from the front](photos/car_monster_front_night.webp)](photos/car_monster_front_night.webp) |
| `car_monster_front_dawn` | `car_monster_front_day` | `car_monster_front_evening` | `car_monster_front_night` |

### Big Stomper, from behind

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Big Stomper, from behind](photos/car_monster_back_dawn.webp)](photos/car_monster_back_dawn.webp) | [![Big Stomper, from behind](photos/car_monster_back_day.webp)](photos/car_monster_back_day.webp) | [![Big Stomper, from behind](photos/car_monster_back_evening.webp)](photos/car_monster_back_evening.webp) | [![Big Stomper, from behind](photos/car_monster_back_night.webp)](photos/car_monster_back_night.webp) |
| `car_monster_back_dawn` | `car_monster_back_day` | `car_monster_back_evening` | `car_monster_back_night` |

### Big Stomper, from the side

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Big Stomper, from the side](photos/car_monster_side_dawn.webp)](photos/car_monster_side_dawn.webp) | [![Big Stomper, from the side](photos/car_monster_side_day.webp)](photos/car_monster_side_day.webp) | [![Big Stomper, from the side](photos/car_monster_side_evening.webp)](photos/car_monster_side_evening.webp) | [![Big Stomper, from the side](photos/car_monster_side_night.webp)](photos/car_monster_side_night.webp) |
| `car_monster_side_dawn` | `car_monster_side_day` | `car_monster_side_evening` | `car_monster_side_night` |

### Big Stomper, from above

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Big Stomper, from above](photos/car_monster_above_dawn.webp)](photos/car_monster_above_dawn.webp) | [![Big Stomper, from above](photos/car_monster_above_day.webp)](photos/car_monster_above_day.webp) | [![Big Stomper, from above](photos/car_monster_above_evening.webp)](photos/car_monster_above_evening.webp) | [![Big Stomper, from above](photos/car_monster_above_night.webp)](photos/car_monster_above_night.webp) |
| `car_monster_above_dawn` | `car_monster_above_day` | `car_monster_above_evening` | `car_monster_above_night` |

## What the player sees

### Inside: Bean

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Inside: Bean](photos/view_inside_bean_dawn.webp)](photos/view_inside_bean_dawn.webp) | [![Inside: Bean](photos/view_inside_bean_day.webp)](photos/view_inside_bean_day.webp) | [![Inside: Bean](photos/view_inside_bean_evening.webp)](photos/view_inside_bean_evening.webp) | [![Inside: Bean](photos/view_inside_bean_night.webp)](photos/view_inside_bean_night.webp) |
| `view_inside_bean_dawn` | `view_inside_bean_day` | `view_inside_bean_evening` | `view_inside_bean_night` |

### Inside: Muddy Buddy

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Inside: Muddy Buddy](photos/view_inside_pickup_dawn.webp)](photos/view_inside_pickup_dawn.webp) | [![Inside: Muddy Buddy](photos/view_inside_pickup_day.webp)](photos/view_inside_pickup_day.webp) | [![Inside: Muddy Buddy](photos/view_inside_pickup_evening.webp)](photos/view_inside_pickup_evening.webp) | [![Inside: Muddy Buddy](photos/view_inside_pickup_night.webp)](photos/view_inside_pickup_night.webp) |
| `view_inside_pickup_dawn` | `view_inside_pickup_day` | `view_inside_pickup_evening` | `view_inside_pickup_night` |

### Inside: Ice cream van

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Inside: Ice cream van](photos/view_inside_icecream_dawn.webp)](photos/view_inside_icecream_dawn.webp) | [![Inside: Ice cream van](photos/view_inside_icecream_day.webp)](photos/view_inside_icecream_day.webp) | [![Inside: Ice cream van](photos/view_inside_icecream_evening.webp)](photos/view_inside_icecream_evening.webp) | [![Inside: Ice cream van](photos/view_inside_icecream_night.webp)](photos/view_inside_icecream_night.webp) |
| `view_inside_icecream_dawn` | `view_inside_icecream_day` | `view_inside_icecream_evening` | `view_inside_icecream_night` |

### Inside: Rocket

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Inside: Rocket](photos/view_inside_rocket_dawn.webp)](photos/view_inside_rocket_dawn.webp) | [![Inside: Rocket](photos/view_inside_rocket_day.webp)](photos/view_inside_rocket_day.webp) | [![Inside: Rocket](photos/view_inside_rocket_evening.webp)](photos/view_inside_rocket_evening.webp) | [![Inside: Rocket](photos/view_inside_rocket_night.webp)](photos/view_inside_rocket_night.webp) |
| `view_inside_rocket_dawn` | `view_inside_rocket_day` | `view_inside_rocket_evening` | `view_inside_rocket_night` |

### Inside: Big Stomper

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Inside: Big Stomper](photos/view_inside_monster_dawn.webp)](photos/view_inside_monster_dawn.webp) | [![Inside: Big Stomper](photos/view_inside_monster_day.webp)](photos/view_inside_monster_day.webp) | [![Inside: Big Stomper](photos/view_inside_monster_evening.webp)](photos/view_inside_monster_evening.webp) | [![Inside: Big Stomper](photos/view_inside_monster_night.webp)](photos/view_inside_monster_night.webp) |
| `view_inside_monster_dawn` | `view_inside_monster_day` | `view_inside_monster_evening` | `view_inside_monster_night` |

### Behind the car

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Behind the car](photos/view_behind_dawn.webp)](photos/view_behind_dawn.webp) | [![Behind the car](photos/view_behind_day.webp)](photos/view_behind_day.webp) | [![Behind the car](photos/view_behind_evening.webp)](photos/view_behind_evening.webp) | [![Behind the car](photos/view_behind_night.webp)](photos/view_behind_night.webp) |
| `view_behind_dawn` | `view_behind_day` | `view_behind_evening` | `view_behind_night` |

### On the bonnet

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![On the bonnet](photos/view_bonnet_dawn.webp)](photos/view_bonnet_dawn.webp) | [![On the bonnet](photos/view_bonnet_day.webp)](photos/view_bonnet_day.webp) | [![On the bonnet](photos/view_bonnet_evening.webp)](photos/view_bonnet_evening.webp) | [![On the bonnet](photos/view_bonnet_night.webp)](photos/view_bonnet_night.webp) |
| `view_bonnet_dawn` | `view_bonnet_day` | `view_bonnet_evening` | `view_bonnet_night` |

### From far away

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![From far away](photos/view_far_dawn.webp)](photos/view_far_dawn.webp) | [![From far away](photos/view_far_day.webp)](photos/view_far_day.webp) | [![From far away](photos/view_far_evening.webp)](photos/view_far_evening.webp) | [![From far away](photos/view_far_night.webp)](photos/view_far_night.webp) |
| `view_far_dawn` | `view_far_day` | `view_far_evening` | `view_far_night` |

### On the way with a pizza, with the ring in sight

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![On the way with a pizza, with the ring in sight](photos/view_job_dawn.webp)](photos/view_job_dawn.webp) | [![On the way with a pizza, with the ring in sight](photos/view_job_day.webp)](photos/view_job_day.webp) | [![On the way with a pizza, with the ring in sight](photos/view_job_evening.webp)](photos/view_job_evening.webp) | [![On the way with a pizza, with the ring in sight](photos/view_job_night.webp)](photos/view_job_night.webp) |
| `view_job_dawn` | `view_job_day` | `view_job_evening` | `view_job_night` |

## Other cars

### A car in traffic, from the front

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![A car in traffic, from the front](photos/traffic_front_dawn.webp)](photos/traffic_front_dawn.webp) | [![A car in traffic, from the front](photos/traffic_front_day.webp)](photos/traffic_front_day.webp) | [![A car in traffic, from the front](photos/traffic_front_evening.webp)](photos/traffic_front_evening.webp) | [![A car in traffic, from the front](photos/traffic_front_night.webp)](photos/traffic_front_night.webp) |
| `traffic_front_dawn` | `traffic_front_day` | `traffic_front_evening` | `traffic_front_night` |

### A car in traffic, from behind

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![A car in traffic, from behind](photos/traffic_back_dawn.webp)](photos/traffic_back_dawn.webp) | [![A car in traffic, from behind](photos/traffic_back_day.webp)](photos/traffic_back_day.webp) | [![A car in traffic, from behind](photos/traffic_back_evening.webp)](photos/traffic_back_evening.webp) | [![A car in traffic, from behind](photos/traffic_back_night.webp)](photos/traffic_back_night.webp) |
| `traffic_back_dawn` | `traffic_back_day` | `traffic_back_evening` | `traffic_back_night` |

### Police, from the front

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Police, from the front](photos/police_front_dawn.webp)](photos/police_front_dawn.webp) | [![Police, from the front](photos/police_front_day.webp)](photos/police_front_day.webp) | [![Police, from the front](photos/police_front_evening.webp)](photos/police_front_evening.webp) | [![Police, from the front](photos/police_front_night.webp)](photos/police_front_night.webp) |
| `police_front_dawn` | `police_front_day` | `police_front_evening` | `police_front_night` |

### Police, from behind

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Police, from behind](photos/police_back_dawn.webp)](photos/police_back_dawn.webp) | [![Police, from behind](photos/police_back_day.webp)](photos/police_back_day.webp) | [![Police, from behind](photos/police_back_evening.webp)](photos/police_back_evening.webp) | [![Police, from behind](photos/police_back_night.webp)](photos/police_back_night.webp) |
| `police_back_dawn` | `police_back_day` | `police_back_evening` | `police_back_night` |

### The thief

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![The thief](photos/thief_back_dawn.webp)](photos/thief_back_dawn.webp) | [![The thief](photos/thief_back_day.webp)](photos/thief_back_day.webp) | [![The thief](photos/thief_back_evening.webp)](photos/thief_back_evening.webp) | [![The thief](photos/thief_back_night.webp)](photos/thief_back_night.webp) |
| `thief_back_dawn` | `thief_back_day` | `thief_back_evening` | `thief_back_night` |

## Broken cars

### After one crash

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![After one crash](photos/crash_small_dawn.webp)](photos/crash_small_dawn.webp) | [![After one crash](photos/crash_small_day.webp)](photos/crash_small_day.webp) | [![After one crash](photos/crash_small_evening.webp)](photos/crash_small_evening.webp) | [![After one crash](photos/crash_small_night.webp)](photos/crash_small_night.webp) |
| `crash_small_dawn` | `crash_small_day` | `crash_small_evening` | `crash_small_night` |

### Broken, from the front

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Broken, from the front](photos/crash_big_dawn.webp)](photos/crash_big_dawn.webp) | [![Broken, from the front](photos/crash_big_day.webp)](photos/crash_big_day.webp) | [![Broken, from the front](photos/crash_big_evening.webp)](photos/crash_big_evening.webp) | [![Broken, from the front](photos/crash_big_night.webp)](photos/crash_big_night.webp) |
| `crash_big_dawn` | `crash_big_day` | `crash_big_evening` | `crash_big_night` |

### Broken, from behind

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Broken, from behind](photos/crash_big_back_dawn.webp)](photos/crash_big_back_dawn.webp) | [![Broken, from behind](photos/crash_big_back_day.webp)](photos/crash_big_back_day.webp) | [![Broken, from behind](photos/crash_big_back_evening.webp)](photos/crash_big_back_evening.webp) | [![Broken, from behind](photos/crash_big_back_night.webp)](photos/crash_big_back_night.webp) |
| `crash_big_back_dawn` | `crash_big_back_day` | `crash_big_back_evening` | `crash_big_back_night` |

### Broken, from inside

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Broken, from inside](photos/crash_inside_dawn.webp)](photos/crash_inside_dawn.webp) | [![Broken, from inside](photos/crash_inside_day.webp)](photos/crash_inside_day.webp) | [![Broken, from inside](photos/crash_inside_evening.webp)](photos/crash_inside_evening.webp) | [![Broken, from inside](photos/crash_inside_night.webp)](photos/crash_inside_night.webp) |
| `crash_inside_dawn` | `crash_inside_day` | `crash_inside_evening` | `crash_inside_night` |

## People

### Person 1

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Person 1](photos/person_1_dawn.webp)](photos/person_1_dawn.webp) | [![Person 1](photos/person_1_day.webp)](photos/person_1_day.webp) | [![Person 1](photos/person_1_evening.webp)](photos/person_1_evening.webp) | [![Person 1](photos/person_1_night.webp)](photos/person_1_night.webp) |
| `person_1_dawn` | `person_1_day` | `person_1_evening` | `person_1_night` |

### Person 2

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Person 2](photos/person_2_dawn.webp)](photos/person_2_dawn.webp) | [![Person 2](photos/person_2_day.webp)](photos/person_2_day.webp) | [![Person 2](photos/person_2_evening.webp)](photos/person_2_evening.webp) | [![Person 2](photos/person_2_night.webp)](photos/person_2_night.webp) |
| `person_2_dawn` | `person_2_day` | `person_2_evening` | `person_2_night` |

### Person 3

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Person 3](photos/person_3_dawn.webp)](photos/person_3_dawn.webp) | [![Person 3](photos/person_3_day.webp)](photos/person_3_day.webp) | [![Person 3](photos/person_3_evening.webp)](photos/person_3_evening.webp) | [![Person 3](photos/person_3_night.webp)](photos/person_3_night.webp) |
| `person_3_dawn` | `person_3_day` | `person_3_evening` | `person_3_night` |

### Person 4

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Person 4](photos/person_4_dawn.webp)](photos/person_4_dawn.webp) | [![Person 4](photos/person_4_day.webp)](photos/person_4_day.webp) | [![Person 4](photos/person_4_evening.webp)](photos/person_4_evening.webp) | [![Person 4](photos/person_4_night.webp)](photos/person_4_night.webp) |
| `person_4_dawn` | `person_4_day` | `person_4_evening` | `person_4_night` |

### Person 5

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Person 5](photos/person_5_dawn.webp)](photos/person_5_dawn.webp) | [![Person 5](photos/person_5_day.webp)](photos/person_5_day.webp) | [![Person 5](photos/person_5_evening.webp)](photos/person_5_evening.webp) | [![Person 5](photos/person_5_night.webp)](photos/person_5_night.webp) |
| `person_5_dawn` | `person_5_day` | `person_5_evening` | `person_5_night` |

### Person 6

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Person 6](photos/person_6_dawn.webp)](photos/person_6_dawn.webp) | [![Person 6](photos/person_6_day.webp)](photos/person_6_day.webp) | [![Person 6](photos/person_6_evening.webp)](photos/person_6_evening.webp) | [![Person 6](photos/person_6_night.webp)](photos/person_6_night.webp) |
| `person_6_dawn` | `person_6_day` | `person_6_evening` | `person_6_night` |

### Somebody from behind

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Somebody from behind](photos/person_back_dawn.webp)](photos/person_back_dawn.webp) | [![Somebody from behind](photos/person_back_day.webp)](photos/person_back_day.webp) | [![Somebody from behind](photos/person_back_evening.webp)](photos/person_back_evening.webp) | [![Somebody from behind](photos/person_back_night.webp)](photos/person_back_night.webp) |
| `person_back_dawn` | `person_back_day` | `person_back_evening` | `person_back_night` |

### People on the pavement

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![People on the pavement](photos/people_street_dawn.webp)](photos/people_street_dawn.webp) | [![People on the pavement](photos/people_street_day.webp)](photos/people_street_day.webp) | [![People on the pavement](photos/people_street_evening.webp)](photos/people_street_evening.webp) | [![People on the pavement](photos/people_street_night.webp)](photos/people_street_night.webp) |
| `people_street_dawn` | `people_street_day` | `people_street_evening` | `people_street_night` |

### Somebody who likes your horn

| Dawn | Day | Evening | Night |
| --- | --- | --- | --- |
| [![Somebody who likes your horn](photos/people_cheer_dawn.webp)](photos/people_cheer_dawn.webp) | [![Somebody who likes your horn](photos/people_cheer_day.webp)](photos/people_cheer_day.webp) | [![Somebody who likes your horn](photos/people_cheer_evening.webp)](photos/people_cheer_evening.webp) | [![Somebody who likes your horn](photos/people_cheer_night.webp)](photos/people_cheer_night.webp) |
| `people_cheer_dawn` | `people_cheer_day` | `people_cheer_evening` | `people_cheer_night` |
